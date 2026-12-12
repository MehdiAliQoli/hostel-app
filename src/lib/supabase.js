import { createClient } from "@supabase/supabase-js";

// These two values come from your .env file.
// Supabase project -> Project Settings -> API -> "Project URL" and "anon public" key.
// The anon key is safe in the browser. NEVER put any secret admin key here.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || supabaseUrl.startsWith("PASTE") || !supabaseAnonKey || supabaseAnonKey.startsWith("PASTE")) {
  console.error("Supabase keys are missing. Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the .env file.");
}

// Fake domain, no emails are ever sent. If Supabase rejects this domain,
// change it here AND in scripts/create_users.js.
export const LOGIN_EMAIL_DOMAIN = "meezanhostel.app";

// The one Supabase client used by the whole app.
export const supabase = createClient(
  supabaseUrl && !supabaseUrl.startsWith("PASTE") ? supabaseUrl : "http://localhost:54321",
  supabaseAnonKey && !supabaseAnonKey.startsWith("PASTE") ? supabaseAnonKey : "missing-key"
);
