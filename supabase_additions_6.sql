-- Read-only administration role.
-- Run after supabase_additions_5.sql.

INSERT INTO public.roles (name)
SELECT 'administration'
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles WHERE name = 'administration'
);

-- This role can read all application tables but receives no write policies.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'roles','users','user_roles','students','wardens','academic_years',
    'performance_categories','presentations','presentation_marks',
    'hostel_tests','hostel_test_results','college_tests','college_test_results',
    'discipline_marks','cabinet_positions','cabinets','cabinet_members',
    'cabinet_pdf_exports','cabinet_reviews','review_scores','warden_cabinet_ratings',
    'review_weightage','yearly_awards','polls','poll_candidates','poll_votes',
    'notifications','audit_logs','study_groups','subjects','group_subjects',
    'monthly_tests'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS administration_read ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY administration_read ON public.%I FOR SELECT USING (has_role(''administration''))',
      t
    );
  END LOOP;
END $$;

-- Read-only role can use staff reporting functions, but not poll mutations.
CREATE OR REPLACE FUNCTION get_cabinet_members(p_cabinet_id int)
RETURNS TABLE (member_id int, position_id int, position_name text, student_id int,
               roll_no text, student_name text, is_me boolean, i_reviewed boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me int := current_student_id();
BEGIN
  IF NOT (has_role('student') OR has_role('warden') OR has_role('admin')
          OR has_role('administration')) THEN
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

CREATE OR REPLACE FUNCTION get_poll_candidates(p_poll_id int)
RETURNS TABLE (candidate_id int, student_id int, student_name text, roll_no text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('student') THEN
    IF NOT EXISTS (SELECT 1 FROM polls p WHERE p.id = p_poll_id AND p.status <> 'draft') THEN
      RAISE EXCEPTION 'Poll not found';
    END IF;
  ELSIF NOT (has_role('warden') OR has_role('admin') OR has_role('administration')) THEN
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

CREATE OR REPLACE FUNCTION get_poll_results(p_poll_id int)
RETURNS TABLE (candidate_id int, student_name text, roll_no text, votes int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('student') THEN
    IF NOT EXISTS (SELECT 1 FROM polls p WHERE p.id = p_poll_id AND p.status = 'closed') THEN
      RAISE EXCEPTION 'Results are shown after the poll is closed';
    END IF;
  ELSIF NOT (has_role('warden') OR has_role('admin') OR has_role('administration')) THEN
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

CREATE OR REPLACE FUNCTION get_student_performance(p_student_id int, p_academic_year_id int)
RETURNS TABLE (category text, obtained numeric, possible numeric, percentage numeric, item_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('student') THEN
    IF p_student_id IS DISTINCT FROM current_student_id() THEN
      RAISE EXCEPTION 'You can only view your own performance';
    END IF;
  ELSIF NOT (has_role('warden') OR has_role('admin') OR has_role('administration')) THEN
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

CREATE OR REPLACE FUNCTION get_all_students_performance(p_academic_year_id int)
RETURNS TABLE (student_id int, roll_no text, full_name text, batch text,
               presentation_pct numeric, hostel_pct numeric, college_pct numeric,
               discipline_total numeric, overall_pct numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (has_role('warden') OR has_role('admin') OR has_role('administration')) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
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
  LEFT JOIN hst ON hst.sid = s.id
  LEFT JOIN col ON col.sid = s.id
  LEFT JOIN disc ON disc.sid = s.id
  WHERE s.is_active
  ORDER BY s.roll_no;
END $$;

CREATE OR REPLACE FUNCTION get_award_scores(p_academic_year_id int)
RETURNS TABLE (position_id int, position_name text, student_id int, student_name text,
               avg_warden numeric, avg_student numeric, review_count int, final_score numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ww numeric;
  v_sw numeric;
BEGIN
  IF NOT (has_role('admin') OR has_role('administration')) THEN
    RAISE EXCEPTION 'Admin or read-only administration role required';
  END IF;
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
    LEFT JOIN warden_avg wa ON wa.mid = mb.mid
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

-- Read-only accounts can change their password, but cannot edit profile photos.
CREATE OR REPLACE FUNCTION update_my_avatar(p_avatar_url TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF has_role('administration') THEN
    RAISE EXCEPTION 'This account has read-only access';
  END IF;
  UPDATE users
  SET avatar_url = NULLIF(trim(p_avatar_url), '')
  WHERE auth_id = auth.uid() AND is_active;
END $$;

DROP POLICY IF EXISTS profile_photos_update ON storage.objects;
CREATE POLICY profile_photos_update
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = current_user_id()::text
  AND NOT has_role('administration')
)
WITH CHECK (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = current_user_id()::text
  AND NOT has_role('administration')
);

DROP POLICY IF EXISTS profile_photos_delete ON storage.objects;
CREATE POLICY profile_photos_delete
ON storage.objects FOR DELETE
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = current_user_id()::text
  AND NOT has_role('administration')
);
