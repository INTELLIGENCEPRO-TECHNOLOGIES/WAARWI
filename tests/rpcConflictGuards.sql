-- Run against the migrated database. An unconditional 40001 may keep the
-- Data API retrying a request whose business inputs can no longer succeed.
DO $test$
DECLARE
  offenders text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text)
    INTO offenders
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname IN ('public', 'shop_internal')
     AND p.prokind IN ('f', 'p')
     AND p.prosrc ~* $pattern$(\mERRCODE\s*=\s*'(40001|serialization_failure)'|\mRAISE\s+(EXCEPTION\s+)?(SQLSTATE\s+'40001'|serialization_failure\M))$pattern$
     AND NOT EXISTS (
       SELECT 1 FROM pg_depend d
        WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
     );
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Unconditional serialization failures in application routines: %', offenders;
  END IF;
END;
$test$;
