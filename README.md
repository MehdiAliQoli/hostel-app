# Meezan Hostel: Student Performance Website

Vite + React (plain JavaScript) + Supabase. Student side only for now: performance
tracking, monthly cabinet, cabinet reviews, yearly awards and polls.
Three roles: **student**, **warden**, **admin**. Invite-only: there is no sign-up page.

## 1. Install

You need Node.js 18 or newer.

```
npm install
```

## 2. Paste your Supabase keys

1. Create a project at https://supabase.com.
2. Go to **Project Settings -> API**.
3. Open the file `.env` and paste the **Project URL** and the **anon public** key.
   (`.env` already exists. `.env.example` shows the format.)
4. For the account script, copy `.env.scripts.example` to `.env.scripts` and paste the
   **Project URL** and the **service_role** key there.
   The service_role key must NEVER go into `.env`, into `src/`, or into git.

## 3. Supabase settings (once)

In Supabase go to Authentication -> Sign In / Providers, turn OFF 'Allow new users to sign up', keep only the Email provider enabled, and turn OFF all other providers (Google, GitHub, etc.). Turn OFF 'Confirm email'.

## 4. Run the SQL files (in this order)

In Supabase open **SQL Editor** and run:

1. Your main schema file (the `CREATE TABLE` script you gave me).
2. `supabase_additions.sql` (login columns, security rules, functions).
3. `supabase_additions_2.sql` (RLS policies for study groups and subjects).
4. `supabase_additions_3.sql` (monthly-test grouping and separate subject totals).
5. `supabase_additions_4.sql` (presentation group stored per student result).
6. `supabase_additions_5.sql` (profile details and profile-picture storage).
6. Remove the `--` in front of the example inserts at the bottom of
   `supabase_additions.sql` (section 6): put your real cabinet positions and one academic
   year (marked current). Run those lines.

## 5. Create the first admin

```
node scripts/create_users.js staff --role admin --username admin1 --name "Your Name"
```

The password is printed once. Log in with username `admin1` and that password; the site
will ask you to choose a new one. Then create a warden the same way with `--role warden`.

## 6. Create students

Make a CSV with the columns `full_name,erp,room_no,batch,year_level,group_code`
(year level is 1 or 2 and group code is `PRE_ENG`, `PRE_MED` or `ICS`; see
`students.example.csv`):

```
node scripts/create_users.js students students.csv
```

On the Tests page, a warden can create one subject test or a whole monthly test.
Monthly-test CSV imports use `erp` followed by subject codes (for example
`erp,english,urdu,islamiyat,pst,che,math,phy,cs,bio`). Subjects that are not assigned
to the student's saved group and year are ignored.

This creates every account with a random password and writes `students_credentials.csv`.
Give each student their password, then delete that file. Students must change the
password at first login.

Other commands:

```
node scripts/create_users.js reset --id 12345        # new random password
node scripts/create_users.js deactivate --id 12345   # student left the hostel
```

## 7. Start the website

```
npm run dev
```

Open the address it prints (usually http://localhost:5173).

## How login works

The ERP number (or staff username) is turned into a fake email
`<id>@meezanhostel.app`. No emails are ever sent. If Supabase rejects this domain, change
it in `src/lib/supabase.js` AND in `scripts/create_users.js`.

## Conflicts between your prompt and the schema, and how I fixed them

1. **Students cannot read other students' names.** RLS must hide `users`/`students` from
   students, but the cabinet and polls need names. Fix: SQL functions `get_cabinet_members`
   and `get_poll_candidates` return only names and roll numbers.
2. **Loading my own profile.** A person with no role must see nothing, so there is no
   "read my own users row" policy. Fix: the function `get_my_profile()` returns my user,
   roles, student id and warden id (used by `AuthContext`).
3. **Admins have no `wardens` row**, but `cabinets.created_by`, `polls.created_by`,
   `discipline_marks.warden_id` and `warden_cabinet_ratings.warden_id` are NOT NULL and point
   to `wardens`. Fix: `create_users.js staff` also creates a `wardens` row for admins.
4. **Ties in polls.** `close_poll` leaves the winner empty on a tie, so I added
   `set_poll_winner(poll, candidate)` so the warden can choose.
5. **Discipline has no "total marks"**, so it has no percentage. It shows a total, and the
   overall average uses only presentations, hostel tests and college tests.
6. **Only items with a mark count.** If a student has no mark for a test, that test is not
   counted for them (it is not treated as zero).
7. **`get_all_students_performance` takes only the year**, as you specified, so the batch
   filter on the dashboard is applied in the browser.
8. **Votes:** a student can read their own vote rows (so the page knows they voted); they
   never see other students' votes. Results come from `get_poll_results` after closing.
9. **Awards need both scores.** `final_score` is empty unless a position has both a warden
   rating and at least one student review.

## Extra files not in your folder list

`src/lib/format.js` (small percent/date helpers), `src/components/MarksEntry.jsx` and
`src/components/PerformanceView.jsx` (shared by two pages each), `students.example.csv`.

## Where things are

- `src/api/` all Supabase calls (one file per module). Pages only call these functions.
- `src/pages/` one file per page. `src/components/` small shared pieces.
- `supabase_additions.sql` security rules (RLS) and functions.
- `scripts/create_users.js` the only way accounts are created. Runs on your laptop.

## Debugging tips

- Every error is shown on screen and printed in the browser console (F12).
- "permission denied" or empty lists usually mean an RLS policy: check the user has a row
  in `user_roles`, and that students have `is_active = true`.
- Not tested against a live Supabase project: run through the checklist below once.

## Quick test checklist

1. Log in as admin, create an academic year (Years) and set the weightage.
2. Log in as warden: create a presentation, enter marks, create a cabinet for this month.
3. Log in as a student: see the event on Home, your marks, the cabinet, vote in a poll.
4. As the warden, tick "Allow reviews", then review as a student. Confirm the student never
   sees any score.

## Import marks from CSV

On a presentation or test's marks screen, choose a CSV file in the **Import CSV** control.
The file must have a header with `roll_no,marks`, for example:

```csv
roll_no,marks
1001,18
1002,15.5
```

Only active students can be imported. The roll number must match exactly, duplicate rows
are rejected, and marks must be between 0 and the item's total marks. Imported values are
loaded into the table for review; click **Save all marks** to write them to Supabase.
