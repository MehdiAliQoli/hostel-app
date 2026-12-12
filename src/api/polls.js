import { supabase } from "../lib/supabase";

// Gets polls with the position name and cabinet month, newest first.
// (Students only get polls that are not drafts, because of RLS.)
export async function listPolls() {
  const { data, error } = await supabase
    .from("polls")
    .select("*, cabinet_positions(name), cabinets(month_start)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

// Creates a poll in "draft" status. form = { title, position_id, cabinet_id }
export async function createPoll(form, wardenId) {
  const { data, error } = await supabase.from("polls").insert({ ...form, created_by: wardenId }).select().single();
  if (error) throw error;
  return data;
}

// Changes the status of a poll (used to open it: "draft" -> "open").
export async function setPollStatus(pollId, status) {
  const { error } = await supabase.from("polls").update({ status }).eq("id", pollId);
  if (error) throw error;
}

// Gets the candidates of a poll with names (SQL function).
export async function getCandidates(pollId) {
  const { data, error } = await supabase.rpc("get_poll_candidates", { p_poll_id: pollId });
  if (error) throw error;
  return data;
}

// Adds a student as a candidate.
export async function addCandidate(pollId, studentId) {
  const { error } = await supabase.from("poll_candidates").insert({ poll_id: pollId, student_id: studentId });
  if (error) throw error;
}

// Removes a candidate.
export async function removeCandidate(candidateId) {
  const { error } = await supabase.from("poll_candidates").delete().eq("id", candidateId);
  if (error) throw error;
}

// Closes a poll and picks the winner (SQL function). Returns the winner candidate id or null on a tie.
export async function closePoll(pollId) {
  const { data, error } = await supabase.rpc("close_poll", { p_poll_id: pollId });
  if (error) throw error;
  return data;
}

// Warden chooses the winner by hand after a tie (SQL function).
export async function setWinner(pollId, candidateId) {
  const { error } = await supabase.rpc("set_poll_winner", { p_poll_id: pollId, p_candidate_id: candidateId });
  if (error) throw error;
}

// Gets the vote counts of a poll (SQL function). Students: closed polls only.
export async function getResults(pollId) {
  const { data, error } = await supabase.rpc("get_poll_results", { p_poll_id: pollId });
  if (error) throw error;
  return data;
}

// Student casts a vote. The database allows only one vote per student per poll.
export async function castVote(pollId, candidateId, studentId) {
  const { error } = await supabase
    .from("poll_votes")
    .insert({ poll_id: pollId, candidate_id: candidateId, voter_student_id: studentId });
  if (error) throw error;
}

// Gets the ids of the polls this student has already voted in (not who they voted for).
export async function getMyVotedPollIds(studentId) {
  const { data, error } = await supabase.from("poll_votes").select("poll_id").eq("voter_student_id", studentId);
  if (error) throw error;
  return data.map((v) => v.poll_id);
}
