import { supabase } from "../lib/supabase";

// Gets the cabinet of one month (monthStart = "YYYY-MM-01"), or null if none.
export async function getCabinetByMonth(monthStart) {
  const { data, error } = await supabase.from("cabinets").select("*").eq("month_start", monthStart).maybeSingle();
  if (error) throw error;
  return data;
}

// Gets all cabinets, newest month first (used by the poll page dropdown).
export async function listCabinets() {
  const { data, error } = await supabase.from("cabinets").select("id, month_start").order("month_start", { ascending: false });
  if (error) throw error;
  return data;
}

// Creates a cabinet for one month.
export async function createCabinet(yearId, monthStart, wardenId) {
  const { data, error } = await supabase
    .from("cabinets")
    .insert({ academic_year_id: yearId, month_start: monthStart, created_by: wardenId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Turns "reviews open" on or off for a cabinet.
export async function setReviewOpen(cabinetId, isOpen) {
  const { error } = await supabase.from("cabinets").update({ review_open: isOpen }).eq("id", cabinetId);
  if (error) throw error;
}

// Gets the members of a cabinet with names (SQL function).
export async function getCabinetMembers(cabinetId) {
  const { data, error } = await supabase.rpc("get_cabinet_members", { p_cabinet_id: cabinetId });
  if (error) throw error;
  return data;
}

// Gets the fixed list of cabinet positions.
export async function listPositions() {
  const { data, error } = await supabase.from("cabinet_positions").select("id, name").order("id");
  if (error) throw error;
  return data;
}

// Puts a student in a position (adds or replaces).
export async function assignMember(cabinetId, positionId, studentId) {
  const { error } = await supabase
    .from("cabinet_members")
    .upsert(
      { cabinet_id: cabinetId, position_id: positionId, student_id: studentId, source_poll_id: null },
      { onConflict: "cabinet_id,position_id" }
    );
  if (error) throw error;
}

// Removes a member from the cabinet.
export async function removeMember(memberId) {
  const { error } = await supabase.from("cabinet_members").delete().eq("id", memberId);
  if (error) throw error;
}

// Student sends a review (SQL function). The score stays hidden.
export async function submitReview(memberId, score, comment) {
  const { error } = await supabase.rpc("submit_cabinet_review", {
    p_cabinet_member_id: memberId,
    p_score: score,
    p_comment: comment,
  });
  if (error) throw error;
}

// Gets this warden's ratings for one cabinet (warden/admin only).
export async function getWardenRatings(cabinetId, wardenId) {
  const { data, error } = await supabase
    .from("warden_cabinet_ratings")
    .select("cabinet_member_id, score, comment, cabinet_members!inner(cabinet_id)")
    .eq("cabinet_members.cabinet_id", cabinetId)
    .eq("warden_id", wardenId);
  if (error) throw error;
  return data;
}

// Saves (adds or updates) the warden's rating of one cabinet member.
export async function saveWardenRating(memberId, wardenId, score, comment) {
  const { error } = await supabase
    .from("warden_cabinet_ratings")
    .upsert(
      { cabinet_member_id: memberId, warden_id: wardenId, score, comment: comment || null },
      { onConflict: "cabinet_member_id,warden_id" }
    );
  if (error) throw error;
}

// Saves a record that the cabinet PDF was downloaded.
export async function logPdfExport(cabinetId, userId, filePath) {
  const { error } = await supabase
    .from("cabinet_pdf_exports")
    .insert({ cabinet_id: cabinetId, exported_by: userId, file_path: filePath });
  if (error) throw error;
}
