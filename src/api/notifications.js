import { supabase } from "../lib/supabase";

// Gets all notifications (events). The page splits them into upcoming and past.
export async function listNotifications() {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .order("event_date", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return data;
}

// Creates a notification. n = { created_by, type, ref_id, title, details, event_date }
export async function createNotification(n) {
  const { data, error } = await supabase.from("notifications").insert(n).select().single();
  if (error) throw error;
  return data;
}
