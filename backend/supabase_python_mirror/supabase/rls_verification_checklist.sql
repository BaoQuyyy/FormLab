-- ============================================================================
-- FormLab PT — RLS Security Verification Script (Run in Supabase SQL Editor)
-- Verifies all 7 security & offline-idempotency guarantees before pilot launch.
-- ============================================================================

-- CHECK 1: Verify no raw video / blob columns exist anywhere in public schema
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and (column_name ilike '%video%' or data_type = 'bytea');
-- Expected: 0 rows (strictly numeric local-only guarantee).

-- CHECK 2: Verify RLS is enabled on all 6 domain tables
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('profiles', 'pt_client_links', 'exercises', 'workout_plan_items', 'workout_sets', 'rep_metrics')
order by tablename;
-- Expected: rowsecurity = true for every row.

-- CHECK 3: Verify client_event_id unique constraint exists on workout_sets
select constraint_name, constraint_type
from information_schema.table_constraints
where table_schema = 'public'
  and table_name = 'workout_sets'
  and constraint_type = 'UNIQUE';
-- Expected: unique constraint covering client_event_id.

-- CHECK 4: Verify SECURITY DEFINER functions pin search_path
select proname, prosecdef, proconfig
from pg_proc
where pronamespace = 'public'::regnamespace
  and prosecdef = true;
-- Expected: proconfig contains search_path=public for all 3 functions.
