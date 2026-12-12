-- Meezan Hostel: profile details and profile pictures
--
-- Run this after supabase_additions.sql and the other additions files.
-- It adds the profile picture storage bucket and extends get_my_profile.

ALTER TABLE users ADD COLUMN avatar_url TEXT;

INSERT INTO storage.buckets (id, name, public)
VALUES ('profile-photos', 'profile-photos', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

CREATE POLICY profile_photos_select
ON storage.objects FOR SELECT
USING (bucket_id = 'profile-photos');

CREATE POLICY profile_photos_insert
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'profile-photos'
  AND (has_role('student') OR has_role('warden') OR has_role('admin'))
  AND (storage.foldername(name))[1] = current_user_id()::text
);

CREATE POLICY profile_photos_update
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = current_user_id()::text
)
WITH CHECK (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = current_user_id()::text
);

CREATE POLICY profile_photos_delete
ON storage.objects FOR DELETE
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = current_user_id()::text
);

CREATE OR REPLACE FUNCTION update_my_avatar(p_avatar_url TEXT)
RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE users
  SET avatar_url = NULLIF(trim(p_avatar_url), '')
  WHERE auth_id = auth.uid() AND is_active;
$$;

CREATE OR REPLACE FUNCTION get_my_profile() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'user_id', u.id,
    'login_id', u.login_id,
    'full_name', u.full_name,
    'avatar_url', u.avatar_url,
    'must_change_password', u.must_change_password,
    'is_active', u.is_active AND coalesce(s.is_active, TRUE),
    'roles', coalesce((SELECT jsonb_agg(ro.name)
                       FROM user_roles ur JOIN roles ro ON ro.id = ur.role_id
                       WHERE ur.user_id = u.id), '[]'::jsonb),
    'student_id', s.id,
    'roll_no', s.roll_no,
    'room_no', s.room_no,
    'batch', s.batch,
    'year_level', s.year_level,
    'study_group_id', s.study_group_id,
    'study_group_name', sg.name,
    'study_group_code', sg.code,
    'warden_id', w.id,
    'phone', w.phone
  )
  FROM users u
  LEFT JOIN students s ON s.user_id = u.id
  LEFT JOIN study_groups sg ON sg.id = s.study_group_id
  LEFT JOIN wardens w ON w.user_id = u.id
  WHERE u.auth_id = auth.uid()
$$;
