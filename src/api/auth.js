import { supabase, LOGIN_EMAIL_DOMAIN } from "../lib/supabase";

// Logs in with ERP number / username + password (converted to a fake email).
export async function signIn(loginId, password) {
  const email = loginId.trim().toLowerCase() + "@" + LOGIN_EMAIL_DOMAIN;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

// Logs out.
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) console.error("Sign out failed:", error);
}

// Returns the current session, or null if nobody is logged in.
export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

// Loads who I am: user row, roles, student id, warden id (SQL function get_my_profile).
// Returns null if the account has no row in "users".
export async function getMyProfile() {
  const { data, error } = await supabase.rpc("get_my_profile");
  if (error) throw error;
  return data;
}

// Uploads the user's profile picture and saves its public URL.
export async function updateMyAvatar(file, userId) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > 2 * 1024 * 1024) throw new Error("Profile pictures must be 2 MB or smaller.");

  const extension = file.name.split(".").pop().toLowerCase() || "jpg";
  const path = `${userId}/avatar.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("profile-photos")
    .upload(path, file, { upsert: true, contentType: file.type });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from("profile-photos").getPublicUrl(path);
  const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
  const { error } = await supabase.rpc("update_my_avatar", { p_avatar_url: avatarUrl });
  if (error) throw error;
}

// Changes the password, then tells the database the forced change is done.
export async function changePassword(newPassword) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  const { error: error2 } = await supabase.rpc("mark_password_changed");
  if (error2) throw error2;
}
