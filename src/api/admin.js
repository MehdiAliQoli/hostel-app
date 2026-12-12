import { supabase } from "../lib/supabase";

// ---------- Academic years ----------

// Creates an academic year. form = { name, start_date, end_date }
export async function createYear(form) {
  const { error } = await supabase.from("academic_years").insert({ ...form, is_current: false });
  if (error) throw error;
}

// Makes one year the current year (only one can be current).
export async function setCurrentYear(yearId) {
  const off = await supabase.from("academic_years").update({ is_current: false }).eq("is_current", true);
  if (off.error) throw off.error;
  const on = await supabase.from("academic_years").update({ is_current: true }).eq("id", yearId);
  if (on.error) throw on.error;
}

// ---------- Weightage ----------

// Gets the warden/student weight of one academic year (or null if not set).
export async function getWeightage(yearId) {
  const { data, error } = await supabase.from("review_weightage").select("*").eq("academic_year_id", yearId).maybeSingle();
  if (error) throw error;
  return data;
}

// Saves the weights for one academic year (they must add up to 100).
export async function saveWeightage(yearId, wardenWeight, studentWeight, userId) {
  const { error } = await supabase.from("review_weightage").upsert(
    {
      academic_year_id: yearId,
      warden_weight: wardenWeight,
      student_weight: studentWeight,
      set_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "academic_year_id" }
  );
  if (error) throw error;
}

// ---------- Awards ----------

// Gets award scores per position and student (SQL function, admin only).
export async function getAwardScores(yearId) {
  const { data, error } = await supabase.rpc("get_award_scores", { p_academic_year_id: yearId });
  if (error) throw error;
  return data;
}

// Gets the awards already saved for one year.
export async function listAwards(yearId) {
  const { data, error } = await supabase.from("yearly_awards").select("*").eq("academic_year_id", yearId);
  if (error) throw error;
  return data;
}

// Saves the winner of a position award (replaces an earlier winner of the same award).
export async function saveAward(award, userId) {
  const { error } = await supabase.from("yearly_awards").upsert(
    {
      academic_year_id: award.academic_year_id,
      award_name: award.award_name,
      position_id: award.position_id,
      student_id: award.student_id,
      final_score: award.final_score,
      decided_by: userId,
      decided_at: new Date().toISOString(),
    },
    { onConflict: "academic_year_id,award_name" }
  );
  if (error) throw error;
}

// ---------- People ----------

// Gets all students with their login id and name.
export async function listStudents() {
  const { data, error } = await supabase
    .from("students")
    .select("id, roll_no, room_no, batch, year_level, study_group_id, study_groups(name), is_active, users(full_name)")
    .order("roll_no");
  if (error) throw error;
  return data;
}

// Gets all study groups for the admin edit dropdown.
export async function listStudyGroups() {
  const { data, error } = await supabase.from("study_groups").select("id, code, name").order("name");
  if (error) throw error;
  return data;
}

// Gets all wardens (admins who also have a warden profile are included).
export async function listWardens() {
  const { data, error } = await supabase.from("wardens").select("id, phone, users(full_name, login_id)").order("id");
  if (error) throw error;
  return data;
}

// Updates a student's room, batch and active status.
export async function updateStudent(studentId, values) {
  const { error } = await supabase.from("students").update(values).eq("id", studentId);
  if (error) throw error;
}
