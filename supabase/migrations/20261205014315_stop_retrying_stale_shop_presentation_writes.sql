-- A stale editor version must return HTTP 409. SQLSTATE 40001 invites a retry
-- of the same version and can keep a PostgREST connection busy indefinitely.
DO $migration$
DECLARE
  routine regprocedure;
  definition text;
  before_clause constant text := $$RAISE EXCEPTION 'SHOP_PRESENTATION_VERSION_CONFLICT' USING ERRCODE = '40001'$$;
  after_clause constant text := $$RAISE EXCEPTION 'SHOP_PRESENTATION_VERSION_CONFLICT' USING ERRCODE = 'PT409'$$;
BEGIN
  FOREACH routine IN ARRAY ARRAY[
    'public.save_shop_presentation_draft(uuid,jsonb,bigint)'::regprocedure,
    'public.publish_shop_presentation(uuid,bigint)'::regprocedure
  ] LOOP
    definition := pg_get_functiondef(routine);
    IF strpos(definition, before_clause) > 0 THEN
      EXECUTE replace(definition, before_clause, after_clause);
    ELSIF strpos(definition, after_clause) = 0 THEN
      RAISE EXCEPTION 'Unexpected shop presentation conflict handler in %', routine;
    END IF;
  END LOOP;
END;
$migration$;
