// =====================================================================
// Meezan Hostel Karachi: local admin script (run on YOUR laptop only, never in the website).
// This is the ONLY way accounts are created, reset or deactivated.
//
// SETUP (once):
//   1. Copy ".env.scripts.example" to ".env.scripts" (same folder as package.json).
//   2. Paste your SERVICE ROLE key in it (Supabase -> Project Settings -> API -> service_role).
//      NEVER commit that file or put that key in the website code.
//   3. Run "npm install" once.
//
// COMMANDS (run from the project folder):
//   Create students from a CSV (columns: full_name,erp,room_no,batch,year_level,group_code):
//     node scripts/create_users.js students students.csv
//   Create a warden, admin, or read-only administration account:
//     node scripts/create_users.js staff --role warden --username warden1 --name "Name"
//     node scripts/create_users.js staff --role admin  --username admin1  --name "Name"
//     node scripts/create_users.js staff --role administration --username viewer1 --name "Name"
//   Give someone a new random password (also forces a password change at next login):
//     node scripts/create_users.js reset --id 12345
//   Deactivate a student who leaves:
//     node scripts/create_users.js deactivate --id 12345
// =====================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

// Fake email domain. Must be the SAME as LOGIN_EMAIL_DOMAIN in src/lib/supabase.js.
// If Supabase rejects this domain, change it here AND in src/lib/supabase.js.
const LOGIN_EMAIL_DOMAIN = "meezanhostel.app";
const CREDENTIALS_FILE = "students_credentials.csv";

const rootFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// Reads KEY=VALUE lines from .env.scripts into an object.
function readEnvFile() {
  const file = path.join(rootFolder, ".env.scripts");
  if (!fs.existsSync(file)) {
    console.error('Missing ".env.scripts". Copy ".env.scripts.example" to ".env.scripts" and fill it in.');
    process.exit(1);
  }
  const env = {};
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
    const text = line.trim();
    if (!text || text.startsWith("#") || !text.includes("=")) return;
    const index = text.indexOf("=");
    env[text.slice(0, index).trim()] = text.slice(index + 1).trim();
  });
  return env;
}

const env = readEnvFile();
if (!env.SUPABASE_URL || env.SUPABASE_URL.startsWith("PASTE") || !env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY.startsWith("PASTE")) {
  console.error("Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.scripts first.");
  process.exit(1);
}
const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Makes a random 10-character password (no confusing letters like 0/O or 1/l/I).
function randomPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let result = "";
  for (let i = 0; i < 10; i++) result += chars[crypto.randomInt(chars.length)];
  return result;
}

// Turns a login id (ERP or username) into the fake email used by Supabase Auth.
function toEmail(loginId) {
  return loginId.trim().toLowerCase() + "@" + LOGIN_EMAIL_DOMAIN;
}

// Reads the value after a flag, like --id 12345. Returns undefined if the flag is missing.
function getFlag(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

// Splits one CSV line into cells (supports "quoted, cells").
function splitCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else current += ch;
  }
  cells.push(current.trim());
  return cells;
}

// Reads a CSV file into a list of objects using the first line as column names.
function readCsv(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() !== "");
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row = {};
    headers.forEach((h, i) => { row[h] = cells[i] || ""; });
    return row;
  });
}

// Gets the id of a role by name (student, warden, admin).
async function getRoleId(name) {
  const { data, error } = await supabase.from("roles").select("id").eq("name", name).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`Role "${name}" is missing. Run the schema first (it inserts the roles).`);
  return data.id;
}

// Finds the users row for a login id (ERP or username). Returns null if not found.
async function findUser(loginId) {
  const { data, error } = await supabase.from("users").select("id, auth_id, full_name").eq("login_id", loginId).maybeSingle();
  if (error) throw error;
  return data;
}

// Creates the Auth login and the users + user_roles rows. Returns { userId, authId }.
// If a database step fails, the Auth login is deleted again so nothing is left half-made.
async function createLogin(loginId, fullName, roleName, password) {
  const roleId = await getRoleId(roleName);
  const created = await supabase.auth.admin.createUser({ email: toEmail(loginId), password, email_confirm: true });
  if (created.error) throw created.error;
  const authId = created.data.user.id;
  try {
    const userRow = await supabase
      .from("users")
      .insert({ auth_id: authId, login_id: loginId, full_name: fullName, must_change_password: true })
      .select("id")
      .single();
    if (userRow.error) throw userRow.error;
    const roleRow = await supabase.from("user_roles").insert({ user_id: userRow.data.id, role_id: roleId });
    if (roleRow.error) throw roleRow.error;
    return { userId: userRow.data.id, authId };
  } catch (err) {
    await supabase.auth.admin.deleteUser(authId);
    throw err;
  }
}

// Creates all students from a CSV file and writes students_credentials.csv.
async function createStudents(csvFile) {
  if (!csvFile || !fs.existsSync(csvFile)) {
    console.error("Give the CSV file: node scripts/create_users.js students students.csv");
    process.exit(1);
  }
  const rows = readCsv(csvFile);
  const groupsResult = await supabase.from("study_groups").select("id, code");
  if (groupsResult.error) throw groupsResult.error;
  const groupIds = new Map(groupsResult.data.map((group) => [group.code.toUpperCase(), group.id]));
  const credentials = [];
  for (const row of rows) {
    const erp = (row.erp || "").trim();
    const fullName = (row.full_name || "").trim();
    if (!erp || !fullName) {
      console.warn("Skipped a row without full_name or erp:", JSON.stringify(row));
      continue;
    }
    const yearLevel = Number((row.year_level || "").trim());
    const groupCode = (row.group_code || "").trim().toUpperCase();
    if (![1, 2].includes(yearLevel) || !groupIds.has(groupCode)) {
      console.warn(`Skipped ${erp}: year_level must be 1 or 2 and group_code must be PRE_ENG, PRE_MED or ICS.`);
      continue;
    }
    try {
      if (await findUser(erp)) {
        console.warn(`Skipped ${erp} (${fullName}): this ERP already exists.`);
        continue;
      }
      const password = randomPassword();
      const { userId, authId } = await createLogin(erp, fullName, "student", password);
      const student = await supabase
        .from("students")
        .insert({
          user_id: userId,
          roll_no: erp,
          room_no: row.room_no || null,
          batch: row.batch || null,
          year_level: yearLevel,
          study_group_id: groupIds.get(groupCode),
        });
      if (student.error) {
        await supabase.auth.admin.deleteUser(authId);   // removes the users row too (cascade)
        throw student.error;
      }
      credentials.push({ erp, fullName, password });
      console.log(`Created ${erp} (${fullName})`);
    } catch (err) {
      console.error(`FAILED ${erp} (${fullName}): ${err.message}`);
    }
  }

  if (credentials.length > 0) {
    const file = path.join(process.cwd(), CREDENTIALS_FILE);
    const lines = credentials.map((c) => [c.erp, c.fullName, c.password].map((v) => '"' + v.replace(/"/g, '""') + '"').join(","));
    const header = fs.existsSync(file) ? "" : "erp,full_name,password\n";
    fs.appendFileSync(file, header + lines.join("\n") + "\n");
    console.log(`\nCreated ${credentials.length} student(s). Starting passwords are in ${CREDENTIALS_FILE}.`);
    console.log("WARNING: Give each student their password, then delete this file.");
  } else {
    console.log("\nNo new students were created.");
  }
}

// Creates a staff account and prints the password once.
// Wardens and admins get a wardens row because they can create staff-managed records.
async function createStaff(args) {
  const role = getFlag(args, "--role");
  const username = getFlag(args, "--username");
  const name = getFlag(args, "--name");
  if (!["warden", "admin", "administration"].includes(role) || !username || !name) {
    console.error('Usage: node scripts/create_users.js staff --role warden|admin|administration --username user1 --name "Name"');
    process.exit(1);
  }
  if (await findUser(username)) {
    console.error(`The username "${username}" already exists.`);
    process.exit(1);
  }
  const password = randomPassword();
  const { userId, authId } = await createLogin(username, name, role, password);
  if (role !== "administration") {
    const warden = await supabase.from("wardens").insert({ user_id: userId });
    if (warden.error) {
      await supabase.auth.admin.deleteUser(authId);
      throw warden.error;
    }
  }
  console.log(`Created ${role} "${username}" (${name}).`);
  console.log(`Password (shown only once): ${password}`);
  console.log("They must change it at the first login.");
}

// Gives a user a new random password and forces a change at the next login.
async function resetPassword(args) {
  const id = getFlag(args, "--id");
  if (!id) {
    console.error("Usage: node scripts/create_users.js reset --id 12345");
    process.exit(1);
  }
  const user = await findUser(id);
  if (!user) {
    console.error(`No user with login id "${id}".`);
    process.exit(1);
  }
  const password = randomPassword();
  const updated = await supabase.auth.admin.updateUserById(user.auth_id, { password });
  if (updated.error) throw updated.error;
  const flag = await supabase.from("users").update({ must_change_password: true }).eq("id", user.id);
  if (flag.error) throw flag.error;
  console.log(`New password for ${id} (${user.full_name}), shown only once: ${password}`);
}

// Marks a student as not active (they can no longer log in).
async function deactivateStudent(args) {
  const id = getFlag(args, "--id");
  if (!id) {
    console.error("Usage: node scripts/create_users.js deactivate --id 12345");
    process.exit(1);
  }
  const user = await findUser(id);
  if (!user) {
    console.error(`No user with login id "${id}".`);
    process.exit(1);
  }
  const result = await supabase.from("students").update({ is_active: false }).eq("user_id", user.id).select("id");
  if (result.error) throw result.error;
  if (result.data.length === 0) {
    console.error(`"${id}" is not a student.`);
    process.exit(1);
  }
  console.log(`Deactivated ${id} (${user.full_name}).`);
}

// Runs the command typed after "node scripts/create_users.js".
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "students") await createStudents(args[0]);
  else if (command === "staff") await createStaff(args);
  else if (command === "reset") await resetPassword(args);
  else if (command === "deactivate") await deactivateStudent(args);
  else {
    console.error("Commands: students <file.csv> | staff --role ... | reset --id ... | deactivate --id ...");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error:", err.message || err);
  process.exit(1);
});
