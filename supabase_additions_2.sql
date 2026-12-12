-- Run this after the main schema migration and supabase_additions.sql.
-- These policies allow the website to read the new study-group subject tables.

CREATE POLICY study_groups_read ON study_groups FOR SELECT
  USING (has_role('student') OR has_role('warden') OR has_role('admin'));

CREATE POLICY study_groups_admin_all ON study_groups FOR ALL
  USING (has_role('admin')) WITH CHECK (has_role('admin'));

CREATE POLICY subjects_read ON subjects FOR SELECT
  USING (has_role('student') OR has_role('warden') OR has_role('admin'));

CREATE POLICY subjects_admin_all ON subjects FOR ALL
  USING (has_role('admin')) WITH CHECK (has_role('admin'));

CREATE POLICY group_subjects_read ON group_subjects FOR SELECT
  USING (has_role('student') OR has_role('warden') OR has_role('admin'));

CREATE POLICY group_subjects_admin_all ON group_subjects FOR ALL
  USING (has_role('admin')) WITH CHECK (has_role('admin'));
