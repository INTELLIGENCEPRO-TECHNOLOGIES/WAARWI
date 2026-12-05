-- La fonction renvoie un seul bloc. Une affectation directe évite de matérialiser
-- ses octets dans un fichier temporaire pendant la lecture et la validation.
CREATE OR REPLACE FUNCTION public._br_v3_read_block(p_archive_id uuid, p_token uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public._br_v3_archives%ROWTYPE;
  r record;
  b record;
BEGIN
  a := public._br_v3_lock(p_archive_id, p_token, ARRAY['exporting']);
  SELECT * INTO r FROM public._br_v3_next_range(a);
  IF r.o_table IS NULL THEN
    RETURN jsonb_build_object('done', true, 'next_block_no', a.next_block_no);
  END IF;
  b := public._br_v3_block_text(a, a.next_block_no, r.o_table, r.o_ord_from);
  RETURN jsonb_build_object('done', false, 'block_no', a.next_block_no, 'table', r.o_table,
    'ord_from', r.o_ord_from, 'ord_to', b.o_ord_to, 'rows', b.o_rows, 'plain_bytes', b.o_bytes,
    'plain_sha256', encode(sha256(convert_to(b.o_body, 'UTF8')), 'hex'), 'body', b.o_body);
END $$;

CREATE OR REPLACE FUNCTION public._br_v3_commit_block(p_archive_id uuid, p_token uuid, p_block jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public._br_v3_archives%ROWTYPE;
  ex public._br_v3_archive_blocks%ROWTYPE;
  r record;
  b record;
  v_no integer := (p_block->>'block_no')::integer;
  v_attempt uuid := (p_block->>'attempt_id')::uuid;
  v_table text := p_block->>'table';
  v_from bigint := (p_block->>'ord_from')::bigint;
  v_to bigint := (p_block->>'ord_to')::bigint;
  v_rows integer := (p_block->>'rows')::integer;
  v_psha text := p_block->>'plain_sha256';
  v_ssha text := p_block->>'stored_sha256';
  v_sbytes bigint := (p_block->>'stored_bytes')::bigint;
  v_path text := p_block->>'object_path';
  v_kid text := p_block->>'key_id';
  v_nonce text := p_block->>'nonce_hex';
  v_max_stored bigint;
BEGIN
  a := public._br_v3_lock(p_archive_id, p_token, ARRAY['exporting']);

  SELECT * INTO ex FROM public._br_v3_archive_blocks WHERE archive_id = a.id AND block_no = v_no;
  IF FOUND THEN
    IF ex.attempt_id = v_attempt AND ex.stored_sha256 = v_ssha THEN
      RETURN jsonb_build_object('committed', true, 'idempotent', true, 'next_block_no', a.next_block_no);
    END IF;
    RAISE EXCEPTION 'BRV-023: block % already committed by another attempt', v_no USING ERRCODE = '55000';
  END IF;

  IF v_attempt IS NULL OR v_kid IS NULL OR char_length(v_kid) NOT BETWEEN 1 AND 64
     OR v_nonce IS NULL OR v_nonce !~ '^[0-9a-f]{24}$' OR v_psha IS NULL OR v_psha !~ '^[0-9a-f]{64}$'
     OR v_ssha IS NULL OR v_ssha !~ '^[0-9a-f]{64}$' OR v_sbytes IS NULL OR v_sbytes <= 0 THEN
    RAISE EXCEPTION 'BRV-001: invalid block descriptor' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO r FROM public._br_v3_next_range(a);
  IF v_no IS DISTINCT FROM a.next_block_no OR r.o_table IS NULL OR v_table IS DISTINCT FROM r.o_table
     OR v_from IS DISTINCT FROM r.o_ord_from THEN
    RAISE EXCEPTION 'BRV-024: unexpected block % (%:%), expected % (%:%)', v_no, v_table, v_from,
      a.next_block_no, r.o_table, r.o_ord_from USING ERRCODE = '55000';
  END IF;

  b := public._br_v3_block_text(a, v_no, r.o_table, r.o_ord_from);
  IF b.o_ord_to IS DISTINCT FROM v_to OR b.o_rows IS DISTINCT FROM v_rows
     OR encode(sha256(convert_to(b.o_body, 'UTF8')), 'hex') <> v_psha THEN
    RAISE EXCEPTION 'BRV-024: block % content does not match the frozen staging', v_no USING ERRCODE = '55000';
  END IF;

  IF a.key_id IS NOT NULL AND a.key_id <> v_kid THEN
    RAISE EXCEPTION 'BRV-025: archive key is %, block uses %', a.key_id, v_kid USING ERRCODE = '55000';
  END IF;
  IF v_path IS DISTINCT FROM a.storage_prefix || format('blocks/%s-%s.wbr3', lpad(v_no::text, 6, '0'), v_attempt) THEN
    RAISE EXCEPTION 'BRV-024: unexpected object path for block %', v_no USING ERRCODE = '55000';
  END IF;
  v_max_stored := (a.row_max_bytes + 4096)::bigint + (a.row_max_bytes + 4096) / 1000 + 4096;
  IF v_sbytes > v_max_stored THEN
    RAISE EXCEPTION 'BRV-021: stored block % exceeds % bytes', v_no, v_max_stored USING ERRCODE = '54000';
  END IF;

  BEGIN
    INSERT INTO public._br_v3_archive_blocks (archive_id, tenant_id, block_no, table_name, ord_from, ord_to, row_count,
      plain_bytes, plain_sha256, stored_bytes, stored_sha256, object_path, key_id, nonce_hex, attempt_id, committed_fence)
    VALUES (a.id, a.tenant_id, v_no, v_table, v_from, v_to, v_rows, b.o_bytes, v_psha, v_sbytes, v_ssha,
      v_path, v_kid, v_nonce, v_attempt, a.export_fence);
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'BRV-026: nonce or object already used' USING ERRCODE = '55000';
  END;

  UPDATE public._br_v3_archives
     SET key_id = v_kid, cur_table = v_table, cur_ord = v_to, next_block_no = v_no + 1, export_claims = 0
   WHERE id = a.id;
  RETURN jsonb_build_object('committed', true, 'idempotent', false, 'next_block_no', v_no + 1);
END $$;
