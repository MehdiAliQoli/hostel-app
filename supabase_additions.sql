-- =====================================================================
-- Meezan Hostel: additions to the schema (login, security, functions)
--
-- RUN ORDER (Supabase -> SQL Editor):
--   1. First run your main schema file (the CREATE TABLE script).
--   2. Then run THIS file once, all at once.
--   3. Then create the first admin with scripts/create_users.js (see README).
-- If you must run this file again, it will fail on "already exists" lines.
-- Easiest fix: drop the policies/functions it names, or reset and rerun both files.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. AUTH CHANGES (login with ERP number through Supabase Auth)
-- ---------------------------------------------------------------------
ALTER TABLE users ADD COLUMN auth_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE users ADD COLUMN login_id VARCHAR(60) UNIQUE;           -- ERP for students, username for staff
ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;                 -- students have no real email

-- Extra indexes used by the policies and functions below
CREATE INDEX idx_poll_votes_candidate ON poll_votes (candidate_id);
CREATE INDEX idx_user_roles_user      ON user_roles (user_id);

-- ---------------------------------------------------------------------
-- 2. HELPER FUNCTIONS (SECURITY DEFINER = they can read the tables even
--    though the caller is limited by RLS)
-- ---------------------------------------------------------------------

-- id of my row in "users" (null if I have none or I am inactive)
CREATE OR REPLACE FUNCTION current_user_id() RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM users u WHERE u.auth_id = auth.uid() AND u.is_active
$$;

-- id of my row in "students" (null if I am not an ACTIVE student)
CREATE OR REPLACE FUNCTION current_student_id() RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id FROM students s JOIN users u ON u.id = s.user_id
  WHERE u.auth_id = auth.uid() AND u.is_active AND s.is_active
$$;

-- id of my row in "wardens" (admins get a wardens row too, see README)
CREATE OR REPLACE FUNCTION current_warden_id() RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.id FROM wardens w JOIN users u ON u.id = w.user_id
  WHERE u.auth_id = auth.uid() AND u.is_active
$$;

-- true if I have this role ('student', 'warden', 'admin').
-- A student must also be an active student.
CREATE OR REPLACE FUNCTION has_role(p_role text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles ro      ON ro.id = ur.role_id
    WHERE u.auth_id = auth.uid()
      AND u.is_active
      AND ro.name = p_role
      AND (p_role <> 'student'
           OR EXISTS (SELECT 1 FROM students s WHERE s.user_id = u.id AND s.is_active))
  )
$$;

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY
--    Every policy uses has_role(...). Nobody gets access just by being logged in.
-- ---------------------------------------------------------------------

-- 3a. Turn on RLS for every table. Admin: everything. Staff (warden + admin): read everything.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'roles','users','user_roles','students','wardens','academic_years',
    'performance_categories','presentations','presentation_marks',
    'hostel_tests','hostel_test_results','college_tests','college_test_results',
    'discipline_marks','cabinet_positions','cabinets','cabinet_members',
    'cabinet_pdf_exports','cabinet_reviews','review_scores','warden_cabinet_ratings',
    'review_weightage','yearly_awards','polls','poll_candidates','poll_votes',
    'notifications','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY staff_read ON public.%I FOR SELECT
                      USING (has_role('warden') OR has_role('admin'))$p$, t);
    EXECUTE format($p$CREATE POLICY admin_all ON public.%I FOR ALL
                      USING (has_role('admin')) WITH CHECK (has_role('admin'))$p$, t);
  END LOOP;
END $$;

-- 3b. Warden can insert and update these tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'presentations','presentation_marks','hostel_tests','hostel_test_results',
    'college_tests','college_test_results','discipline_marks','cabinets',
    'cabinet_members','cabinet_pdf_exports','warden_cabinet_ratings',
    'polls','poll_candidates','notifications'
  ] LOOP
    EXECUTE format($p$CREATE POLICY warden_insert ON public.%I FOR INSERT
                      WITH CHECK (has_role('warden'))$p$, t);
    EXECUTE format($p$CREATE POLICY warden_update ON public.%I FOR UPDATE
                      USING (has_role('warden')) WITH CHECK (has_role('warden'))$p$, t);
  END LOOP;
END $$;

-- Warden can also remove a cabinet member or a poll candidate added by mistake
CREATE POLICY warden_delete ON cabinet_members FOR DELETE USING (has_role('warden'));
CREATE POLICY warden_delete ON poll_candidates FOR DELETE USING (has_role('warden'));

-- 3c. Student can read these tables (shared information)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'presentations','hostel_tests','college_tests','cabinets','cabinet_members',
    'cabinet_positions','performance_categories','notifications','academic_years',
    'yearly_awards'
  ] LOOP
    EXECUTE format($p$CREATE POLICY student_read ON public.%I FOR SELECT
                      USING (has_role('student'))$p$, t);
  END LOOP;
END $$;

-- 3d. Student can read ONLY THEIR OWN marks
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'presentation_marks','hostel_test_results','college_test_results','discipline_marks'
  ] LOOP
    EXECUTE format($p$CREATE POLICY student_read_own ON public.%I FOR SELECT
                      USING (has_role('student') AND student_id = current_student_id())$p$, t);
  END LOOP;
END $$;

-- 3e. Polls: students see polls that are not drafts, and their candidates
CREATE POLICY student_read ON polls FOR SELECT
  USING (has_role('student') AND status <> 'draft');

CREATE POLICY student_read ON poll_candidates FOR SELECT
  USING (has_role('student')
         AND EXISTS (SELECT 1 FROM polls p WHERE p.id = poll_id AND p.status <> 'draft'));

-- Students see only their own votes (so the app knows they voted) ...
CREATE POLICY student_read_own ON poll_votes FOR SELECT
  USING (has_role('student') AND voter_student_id = current_student_id());

-- ... and can insert ONE vote for themselves, only while the poll is open.
-- "One vote per poll" is enforced by UNIQUE (poll_id, voter_student_id) in the schema.
CREATE POLICY student_vote ON poll_votes FOR INSERT
  WITH CHECK (
    has_role('student')
    AND voter_student_id = current_student_id()
    AND EXISTS (SELECT 1 FROM polls p
                WHERE p.id = poll_id
                  AND p.status = 'open'
                  AND (p.starts_at IS NULL OR p.starts_at <= now())
                  AND (p.ends_at   IS NULL OR p.ends_at   >= now()))
  );

-- Students get NO policy on: review_scores, warden_cabinet_ratings, review_weightage,
-- cabinet_reviews, users, students, wardens, user_roles, roles, audit_logs, cabinet_pdf_exports.
-- With RLS on and no policy, they see nothing there.

-- ---------------------------------------------------------------------
-- 4. FUNCTIONS THE APP CALLS (RPC)
-- ---------------------------------------------------------------------

-- Who am I? Used right after login. Works even if I have no role yet
-- (then roles is an empty list and the app signs me out).
CREATE OR REPLACE FUNCTION get_my_profile() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'user_id', u.id,
    'login_id', u.login_id,
    'full_name', u.full_name,
    'must_change_password', u.must_change_password,
    'is_active', u.is_active AND coalesce(s.is_active, TRUE),
    'roles', coalesce((SELECT jsonb_agg(ro.name)
                       FROM user_roles ur JOIN roles ro ON ro.id = ur.role_id
                       WHERE ur.user_id = u.id), '[]'::jsonb),
    'student_id', s.id,
    'warden_id', w.id
  )
  FROM users u
  LEFT JOIN students s ON s.user_id = u.id
  LEFT JOIN wardens  w ON w.user_id = u.id
  WHERE u.auth_id = auth.uid()
$$;

-- 7. Called after the password was changed (only touches my own row)
CREATE OR REPLACE FUNCTION mark_password_changed() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE users SET must_change_password = FALSE WHERE auth_id = auth.uid()
$$;

-- Cabinet members with names. Students cannot read the students/users tables,
-- so this function returns the names. i_reviewed / is_me are about the caller.
CREATE OR REPLACE FUNCTION get_cabinet_members(p_cabinet_id int)
RETURNS TABLE (member_id int, position_id int, position_name text, student_id int,
               roll_no text, student_name text, is_me boolean, i_reviewed boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me int := current_student_id();
BEGIN
  IF NOT (has_role('student') OR has_role('warden') OR has_role('admin')) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN QUERY
  SELECT cm.id, cm.position_id, cp.name::text, cm.student_id, s.roll_no::text, u.full_name::text,
         coalesce(cm.student_id = v_me, FALSE),
         EXISTS (SELECT 1 FROM cabinet_reviews r
                 WHERE r.cabinet_member_id = cm.id AND r.reviewer_student_id = v_me)
  FROM cabinet_members cm
  JOIN cabinet_positions cp ON cp.id = cm.position_id
  JOIN students s ON s.id = cm.student_id
  JOIN users u ON u.id = s.user_id
  WHERE cm.cabinet_id = p_cabinet_id
  ORDER BY cp.id;
END $$;

-- Poll candidates with names (students: only for polls that are not drafts)
CREATE OR REPLACE FUNCTION get_poll_candidates(p_poll_id int)
RETURNS TABLE (candidate_id int, student_id int, student_name text, roll_no text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('student') THEN
    IF NOT EXISTS (SELECT 1 FROM polls p WHERE p.id = p_poll_id AND p.status <> 'draft') THEN
      RAISE EXCEPTION 'Poll not found';
    END IF;
  ELSIF NOT (has_role('warden') OR has_role('admin')) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN QUERY
  SELECT pc.id, pc.student_id, u.full_name::text, s.roll_no::text
  FROM poll_candidates pc
  JOIN students s ON s.id = pc.student_id
  JOIN users u ON u.id = s.user_id
  WHERE pc.poll_id = p_poll_id
  ORDER BY u.full_name;
END $$;

-- 1. Student submits a review for a cabinet member. The score stays hidden.
CREATE OR REPLACE FUNCTION submit_cabinet_review(p_cabinet_member_id int, p_score numeric, p_comment text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_student int := current_student_id();
  v_open boolean;
  v_member_student int;
  v_review_id int;
BEGIN
  IF NOT has_role('student') OR v_student IS NULL THEN
    RAISE EXCEPTION 'Only students can submit reviews';
  END IF;
  IF p_score IS NULL OR p_score < 1 OR p_score > 5 THEN
    RAISE EXCEPTION 'Score must be between 1 and 5';
  END IF;

  SELECT c.review_open, cm.student_id INTO v_open, v_member_student
  FROM cabinet_members cm JOIN cabinets c ON c.id = cm.cabinet_id
  WHERE cm.id = p_cabinet_member_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cabinet member not found'; END IF;
  IF NOT v_open THEN RAISE EXCEPTION 'Reviews are not open for this cabinet'; END IF;
  IF v_member_student = v_student THEN RAISE EXCEPTION 'You cannot review yourself'; END IF;
  IF EXISTS (SELECT 1 FROM cabinet_reviews r
             WHERE r.cabinet_member_id = p_cabinet_member_id AND r.reviewer_student_id = v_student) THEN
    RAISE EXCEPTION 'You have already reviewed this member';
  END IF;

  INSERT INTO cabinet_reviews (cabinet_member_id, reviewer_student_id, comment)
  VALUES (p_cabinet_member_id, v_student, nullif(trim(p_comment), ''))
  RETURNING id INTO v_review_id;

  INSERT INTO review_scores (review_id, score) VALUES (v_review_id, p_score);
END $$;

-- Internal helper: puts the poll winner into the cabinet (insert or update).
-- Not callable from the website (execute is revoked below).
CREATE OR REPLACE FUNCTION apply_poll_winner(p_poll_id int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_poll polls%ROWTYPE;
  v_student int;
BEGIN
  SELECT * INTO v_poll FROM polls WHERE id = p_poll_id;
  IF v_poll.winner_candidate_id IS NULL OR v_poll.cabinet_id IS NULL THEN RETURN; END IF;
  SELECT pc.student_id INTO v_student FROM poll_candidates pc WHERE pc.id = v_poll.winner_candidate_id;
  INSERT INTO cabinet_members (cabinet_id, position_id, student_id, source_poll_id)
  VALUES (v_poll.cabinet_id, v_poll.position_id, v_student, p_poll_id)
  ON CONFLICT (cabinet_id, position_id)
  DO UPDATE SET student_id = EXCLUDED.student_id, source_poll_id = EXCLUDED.source_poll_id;
END $$;

-- 2. Warden/admin closes a poll. Winner = most votes. Tie or no votes = no winner yet.
CREATE OR REPLACE FUNCTION close_poll(p_poll_id int) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_status text;
  v_top_count int;
  v_winner int;
BEGIN
  IF NOT (has_role('warden') OR has_role('admin')) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT status INTO v_status FROM polls WHERE id = p_poll_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Poll not found'; END IF;
  IF v_status <> 'open' THEN RAISE EXCEPTION 'Only an open poll can be closed'; END IF;

  WITH counts AS (
    SELECT pc.id AS cid, count(v.id) AS votes
    FROM poll_candidates pc LEFT JOIN poll_votes v ON v.candidate_id = pc.id
    WHERE pc.poll_id = p_poll_id
    GROUP BY pc.id
  ),
  top AS (SELECT max(votes) AS m FROM counts)
  SELECT count(*), min(counts.cid) INTO v_top_count, v_winner
  FROM counts, top
  WHERE counts.votes = top.m AND top.m > 0;

  IF v_top_count <> 1 THEN v_winner := NULL; END IF;   -- tie or no votes

  UPDATE polls SET status = 'closed', winner_candidate_id = v_winner WHERE id = p_poll_id;
  PERFORM apply_poll_winner(p_poll_id);
  RETURN v_winner;
END $$;

-- Extra (needed for ties): warden picks the winner of a CLOSED poll by hand.
CREATE OR REPLACE FUNCTION set_poll_winner(p_poll_id int, p_candidate_id int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (has_role('warden') OR has_role('admin')) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM polls WHERE id = p_poll_id AND status = 'closed') THEN
    RAISE EXCEPTION 'The poll must be closed first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM poll_candidates WHERE id = p_candidate_id AND poll_id = p_poll_id) THEN
    RAISE EXCEPTION 'That candidate is not in this poll';
  END IF;
  UPDATE polls SET winner_candidate_id = p_candidate_id WHERE id = p_poll_id;
  PERFORM apply_poll_winner(p_poll_id);
END $$;

-- 3. Poll results. Students only see them after the poll is closed.
CREATE OR REPLACE FUNCTION get_poll_results(p_poll_id int)
RETURNS TABLE (candidate_id int, student_name text, roll_no text, votes int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('student') THEN
    IF NOT EXISTS (SELECT 1 FROM polls p WHERE p.id = p_poll_id AND p.status = 'closed') THEN
      RAISE EXCEPTION 'Results are shown after the poll is closed';
    END IF;
  ELSIF NOT (has_role('warden') OR has_role('admin')) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN QUERY
  SELECT pc.id, u.full_name::text, s.roll_no::text, count(v.id)::int
  FROM poll_candidates pc
  JOIN students s ON s.id = pc.student_id
  JOIN users u ON u.id = s.user_id
  LEFT JOIN poll_votes v ON v.candidate_id = pc.id
  WHERE pc.poll_id = p_poll_id
  GROUP BY pc.id, u.full_name, s.roll_no
  ORDER BY count(v.id) DESC, u.full_name;
END $$;

-- 4. One student, one academic year: totals and percentages per category.
-- Only items where the student has a mark are counted. Discipline has no
-- "total marks", so it only has a total (percentage stays null).
CREATE OR REPLACE FUNCTION get_student_performance(p_student_id int, p_academic_year_id int)
RETURNS TABLE (category text, obtained numeric, possible numeric, percentage numeric, item_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('student') THEN
    IF p_student_id IS DISTINCT FROM current_student_id() THEN
      RAISE EXCEPTION 'You can only view your own performance';
    END IF;
  ELSIF NOT (has_role('warden') OR has_role('admin')) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT 'presentation'::text, sum(m.marks)::numeric, sum(p.total_marks)::numeric,
         round(100 * sum(m.marks) / nullif(sum(p.total_marks), 0), 2), count(*)::int
  FROM presentation_marks m JOIN presentations p ON p.id = m.presentation_id
  WHERE m.student_id = p_student_id AND p.academic_year_id = p_academic_year_id
  UNION ALL
  SELECT 'hostel_test'::text, sum(r.marks)::numeric, sum(t.total_marks)::numeric,
         round(100 * sum(r.marks) / nullif(sum(t.total_marks), 0), 2), count(*)::int
  FROM hostel_test_results r JOIN hostel_tests t ON t.id = r.test_id
  WHERE r.student_id = p_student_id AND t.academic_year_id = p_academic_year_id
  UNION ALL
  SELECT 'college_test'::text, sum(r.marks)::numeric, sum(t.total_marks)::numeric,
         round(100 * sum(r.marks) / nullif(sum(t.total_marks), 0), 2), count(*)::int
  FROM college_test_results r JOIN college_tests t ON t.id = r.test_id
  WHERE r.student_id = p_student_id AND t.academic_year_id = p_academic_year_id
  UNION ALL
  SELECT 'discipline'::text, sum(d.marks)::numeric, NULL::numeric, NULL::numeric, count(*)::int
  FROM discipline_marks d
  WHERE d.student_id = p_student_id AND d.academic_year_id = p_academic_year_id;
END $$;

-- 5. All active students, one row each (admin dashboard). Warden/admin only.
-- overall_pct = average of the percentages that exist (null categories are skipped).
CREATE OR REPLACE FUNCTION get_all_students_performance(p_academic_year_id int)
RETURNS TABLE (student_id int, roll_no text, full_name text, batch text,
               presentation_pct numeric, hostel_pct numeric, college_pct numeric,
               discipline_total numeric, overall_pct numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (has_role('warden') OR has_role('admin')) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN QUERY
  WITH pres AS (
    SELECT m.student_id AS sid, 100 * sum(m.marks) / nullif(sum(p.total_marks), 0) AS pct
    FROM presentation_marks m JOIN presentations p ON p.id = m.presentation_id
    WHERE p.academic_year_id = p_academic_year_id GROUP BY m.student_id
  ), hst AS (
    SELECT r.student_id AS sid, 100 * sum(r.marks) / nullif(sum(t.total_marks), 0) AS pct
    FROM hostel_test_results r JOIN hostel_tests t ON t.id = r.test_id
    WHERE t.academic_year_id = p_academic_year_id GROUP BY r.student_id
  ), col AS (
    SELECT r.student_id AS sid, 100 * sum(r.marks) / nullif(sum(t.total_marks), 0) AS pct
    FROM college_test_results r JOIN college_tests t ON t.id = r.test_id
    WHERE t.academic_year_id = p_academic_year_id GROUP BY r.student_id
  ), disc AS (
    SELECT d.student_id AS sid, sum(d.marks) AS total
    FROM discipline_marks d WHERE d.academic_year_id = p_academic_year_id GROUP BY d.student_id
  )
  SELECT s.id, s.roll_no::text, u.full_name::text, s.batch::text,
         round(pres.pct, 2), round(hst.pct, 2), round(col.pct, 2), disc.total::numeric,
         round((SELECT avg(v.x) FROM (VALUES (pres.pct), (hst.pct), (col.pct)) AS v(x)), 2)
  FROM students s
  JOIN users u ON u.id = s.user_id
  LEFT JOIN pres ON pres.sid = s.id
  LEFT JOIN hst  ON hst.sid  = s.id
  LEFT JOIN col  ON col.sid  = s.id
  LEFT JOIN disc ON disc.sid = s.id
  WHERE s.is_active
  ORDER BY s.roll_no;
END $$;

-- 6. Award scores per position and student for one academic year. Admin only.
-- final = (warden_weight * avg_warden + student_weight * avg_student) / 100
-- Needs both averages; otherwise final_score is null.
CREATE OR REPLACE FUNCTION get_award_scores(p_academic_year_id int)
RETURNS TABLE (position_id int, position_name text, student_id int, student_name text,
               avg_warden numeric, avg_student numeric, review_count int, final_score numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ww numeric;
  v_sw numeric;
BEGIN
  IF NOT has_role('admin') THEN RAISE EXCEPTION 'Admin only'; END IF;
  SELECT rw.warden_weight, rw.student_weight INTO v_ww, v_sw
  FROM review_weightage rw WHERE rw.academic_year_id = p_academic_year_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Set the weightage for this academic year first'; END IF;

  RETURN QUERY
  WITH members AS (
    SELECT cm.id AS mid, cm.position_id AS pid, cm.student_id AS sid
    FROM cabinet_members cm JOIN cabinets c ON c.id = cm.cabinet_id
    WHERE c.academic_year_id = p_academic_year_id
  ), warden_avg AS (
    SELECT wr.cabinet_member_id AS mid, avg(wr.score) AS a
    FROM warden_cabinet_ratings wr GROUP BY wr.cabinet_member_id
  ), student_avg AS (
    SELECT r.cabinet_member_id AS mid, avg(rs.score) AS a, count(*) AS n
    FROM cabinet_reviews r JOIN review_scores rs ON rs.review_id = r.id
    GROUP BY r.cabinet_member_id
  ), per AS (
    SELECT mb.pid, mb.sid, avg(wa.a) AS aw, avg(sa.a) AS asv, coalesce(sum(sa.n), 0) AS n
    FROM members mb
    LEFT JOIN warden_avg wa  ON wa.mid = mb.mid
    LEFT JOIN student_avg sa ON sa.mid = mb.mid
    GROUP BY mb.pid, mb.sid
  )
  SELECT per.pid, cp.name::text, per.sid, u.full_name::text,
         round(per.aw, 2), round(per.asv, 2), per.n::int,
         CASE WHEN per.aw IS NOT NULL AND per.asv IS NOT NULL
              THEN round((v_ww * per.aw + v_sw * per.asv) / 100, 2) END
  FROM per
  JOIN cabinet_positions cp ON cp.id = per.pid
  JOIN students st ON st.id = per.sid
  JOIN users u ON u.id = st.user_id
  ORDER BY cp.id, 8 DESC NULLS LAST;
END $$;

-- ---------------------------------------------------------------------
-- 5. PERMISSIONS ON FUNCTIONS AND TABLES
-- ---------------------------------------------------------------------
-- Logged-out visitors (anon) get nothing.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
-- The website must not call this one directly:
REVOKE EXECUTE ON FUNCTION apply_poll_winner(int) FROM authenticated;

-- ---------------------------------------------------------------------
-- 6. STARTING DATA (edit the names, then remove the "--" in front of the lines)
-- ---------------------------------------------------------------------
-- INSERT INTO cabinet_positions (name) VALUES
--     ('Chairman'), ('Vice Chairman'), ('Mess In-charge'), ('Sports In-charge'),
--     ('Discipline In-charge'), ('Cleanliness In-charge');

-- One academic year, marked as current:
-- INSERT INTO academic_years (name, start_date, end_date, is_current)
-- VALUES ('2026-27', '2026-08-01', '2027-07-31', TRUE);
