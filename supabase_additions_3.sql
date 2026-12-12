-- Run this after the main schema, supabase_additions.sql and supabase_additions_2.sql.
-- A monthly test groups one subject test row per subject, allowing separate totals.

CREATE TABLE monthly_tests (
  id SERIAL PRIMARY KEY,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
  title TEXT NOT NULL,
  held_on DATE NOT NULL,
  test_type TEXT NOT NULL CHECK (test_type IN ('hostel', 'college')),
  created_by INTEGER NOT NULL REFERENCES wardens(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE hostel_tests
  ADD COLUMN monthly_test_id INTEGER REFERENCES monthly_tests(id),
  ADD COLUMN subject_id INTEGER REFERENCES subjects(id);

ALTER TABLE college_tests
  ADD COLUMN monthly_test_id INTEGER REFERENCES monthly_tests(id),
  ADD COLUMN subject_id INTEGER REFERENCES subjects(id);

ALTER TABLE monthly_tests ENABLE ROW LEVEL SECURITY;

CREATE POLICY monthly_tests_staff_read ON monthly_tests FOR SELECT
  USING (has_role('warden') OR has_role('admin'));

CREATE POLICY monthly_tests_admin_all ON monthly_tests FOR ALL
  USING (has_role('admin')) WITH CHECK (has_role('admin'));

CREATE POLICY monthly_tests_warden_insert ON monthly_tests FOR INSERT
  WITH CHECK (has_role('warden'));

CREATE POLICY monthly_tests_warden_update ON monthly_tests FOR UPDATE
  USING (has_role('warden')) WITH CHECK (has_role('warden'));
