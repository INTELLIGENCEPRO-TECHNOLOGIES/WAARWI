CREATE OR REPLACE FUNCTION public._br_v3_block_text(
  p_archive public._br_v3_archives, p_block_no integer, p_table text, p_ord_from bigint,
  OUT o_body text, OUT o_ord_to bigint, OUT o_rows integer, OUT o_bytes integer)
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  r record;
  v_lines text[] := '{}';
  v_bytes bigint := 0;
  v_len bigint;
  v_expect bigint := p_ord_from;
BEGIN
  -- Mémoire bornée par la taille cible + une ligne ; ord est contigu (1..n) par table dans le staging.
  FOR r IN SELECT c.ord, c.row_data::text AS t FROM public._br_capture_rows c
           WHERE c.generation_id = p_archive.generation_id AND c.table_name = p_table AND c.ord >= p_ord_from
           ORDER BY c.ord LIMIT p_archive.max_rows_per_block
  LOOP
    IF r.ord <> v_expect THEN
      RAISE EXCEPTION 'BRV-022: staging gap in % at ord % (expected %)', p_table, r.ord, v_expect USING ERRCODE = '55000';
    END IF;
    v_len := octet_length(r.t) + 1;
    IF v_len - 1 > p_archive.row_max_bytes THEN
      RAISE EXCEPTION 'BRV-021: row too large for format v3 (table %, ord %, % bytes, limit % bytes)',
        p_table, r.ord, v_len - 1, p_archive.row_max_bytes USING ERRCODE = '54000';
    END IF;
    IF cardinality(v_lines) > 0 AND v_bytes + v_len > p_archive.block_target_bytes THEN
      EXIT;
    END IF;
    v_lines := v_lines || r.t;
    v_bytes := v_bytes + v_len;
    v_expect := v_expect + 1;
    IF v_bytes >= p_archive.block_target_bytes THEN
      EXIT;
    END IF;
  END LOOP;
  IF cardinality(v_lines) = 0 THEN
    RAISE EXCEPTION 'BRV-022: no staging row for % from ord %', p_table, p_ord_from USING ERRCODE = '55000';
  END IF;
  o_rows := cardinality(v_lines);
  o_ord_to := p_ord_from + o_rows - 1;
  -- ord commence à 1. L'en-tête et la ligne finale encadrent les données
  -- dans le même tableau pour ne construire le texte du bloc qu'une seule fois.
  v_lines[0] := jsonb_build_object('format', 'waarwi-br-block', 'format_version', 3, 'tenant_id', p_archive.tenant_id,
              'archive_id', p_archive.id, 'generation_id', p_archive.generation_id, 'block_no', p_block_no,
              'table', p_table, 'ord_from', p_ord_from, 'ord_to', o_ord_to, 'rows', o_rows)::text;
  v_lines[o_rows + 1] := '';
  o_body := array_to_string(v_lines, E'\n');
  o_bytes := octet_length(o_body);
END $$;
