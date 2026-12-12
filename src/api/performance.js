import { supabase } from "../lib/supabase";
import { createNotification } from "./notifications";

// The two kinds of monthly tests use different tables.
const TEST_TABLES = {
  hostel: { tests: "hostel_tests", results: "hostel_test_results", category: "Hostel Test", notifType: "hostel_test", label: "Hostel test" },
  college: { tests: "college_tests", results: "college_test_results", category: "College Test", notifType: "college_test", label: "College test" },
};

// Gets all academic years, newest first.
export async function getAcademicYears() {
  const { data, error } = await supabase.from("academic_years").select("*").order("start_date", { ascending: false });
  if (error) throw error;
  return data;
}

// Gets the academic year marked as current (or null).
export async function getCurrentYear() {
  const { data, error } = await supabase.from("academic_years").select("*").eq("is_current", true).maybeSingle();
  if (error) throw error;
  return data;
}

// Gets the id of a performance category by its name (for example "Presentation").
async function getCategoryId(name) {
  const { data, error } = await supabase.from("performance_categories").select("id").eq("name", name).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`Category "${name}" is missing in performance_categories.`);
  return data.id;
}

// Gets totals and percentages per category for one student and year (SQL function).
export async function getStudentSummary(studentId, yearId) {
  const { data, error } = await supabase.rpc("get_student_performance", {
    p_student_id: studentId,
    p_academic_year_id: yearId,
  });
  if (error) throw error;
  return data;
}

// Gets every single item (marks + total marks) for one student and year.
export async function getStudentItems(studentId, yearId) {
  const pres = await supabase
    .from("presentation_marks")
    .select("id, marks, presentation_group, presentations!inner(title, held_on, total_marks, academic_year_id)")
    .eq("student_id", studentId)
    .eq("presentations.academic_year_id", yearId);
  if (pres.error) throw pres.error;

  const hostel = await supabase
    .from("hostel_test_results")
    .select("id, marks, subjects(name), hostel_tests!inner(title, held_on, total_marks, academic_year_id)")
    .eq("student_id", studentId)
    .eq("hostel_tests.academic_year_id", yearId);
  if (hostel.error) throw hostel.error;

  const college = await supabase
    .from("college_test_results")
    .select("id, marks, subjects(name), college_tests!inner(title, held_on, total_marks, academic_year_id)")
    .eq("student_id", studentId)
    .eq("college_tests.academic_year_id", yearId);
  if (college.error) throw college.error;

  const discipline = await supabase
    .from("discipline_marks")
    .select("id, marks, reason, given_on")
    .eq("student_id", studentId)
    .eq("academic_year_id", yearId)
    .order("given_on", { ascending: false });
  if (discipline.error) throw discipline.error;

  return {
    presentations: pres.data,
    hostelTests: hostel.data,
    collegeTests: college.data,
    discipline: discipline.data,
  };
}

// Gets name, roll no, room and batch of one student (warden/admin only).
export async function getStudentBasic(studentId) {
  const { data, error } = await supabase
    .from("students")
    .select("id, roll_no, room_no, batch, users(full_name)")
    .eq("id", studentId)
    .single();
  if (error) throw error;
  return data;
}

// Gets one row per student for the admin dashboard (SQL function).
export async function getAllStudentsPerformance(yearId) {
  const { data, error } = await supabase.rpc("get_all_students_performance", { p_academic_year_id: yearId });
  if (error) throw error;
  return data;
}

// Gets presentation and test rows needed for academic trend charts.
export async function getAcademicTrends(yearId) {
  const presentations = await supabase
    .from("presentation_marks")
    .select("presentation_id, student_id, marks, students(batch), presentations!inner(id, title, held_on, total_marks, academic_year_id)")
    .eq("presentations.academic_year_id", yearId);
  if (presentations.error) throw presentations.error;

  const hostel = await supabase
    .from("hostel_test_results")
    .select("test_id, student_id, marks, students(batch), subjects(id, code, name), hostel_tests!inner(id, title, held_on, total_marks, academic_year_id)")
    .eq("hostel_tests.academic_year_id", yearId);
  if (hostel.error) throw hostel.error;

  const college = await supabase
    .from("college_test_results")
    .select("test_id, student_id, marks, students(batch), subjects(id, code, name), college_tests!inner(id, title, held_on, total_marks, academic_year_id)")
    .eq("college_tests.academic_year_id", yearId);
  if (college.error) throw college.error;

  return { presentations: presentations.data, hostel: hostel.data, college: college.data };
}

// Gets all active students with their names (for the marks tables and dropdowns).
export async function listActiveStudents() {
  const { data, error } = await supabase
    .from("students")
    .select("id, roll_no, batch, year_level, study_group_id, study_groups(name, code), users(full_name)")
    .eq("is_active", true)
    .order("roll_no");
  if (error) throw error;
  return data;
}

// ---------- Presentations ----------

// Creates a presentation and its notification.
// form = { academic_year_id, title, content, held_on, total_marks }
export async function createPresentation(form, wardenId, userId) {
  const categoryId = await getCategoryId("Presentation");
  const { data, error } = await supabase
    .from("presentations")
    .insert({ ...form, category_id: categoryId, created_by: wardenId })
    .select()
    .single();
  if (error) throw error;
  await createNotification({
    created_by: userId,
    type: "presentation",
    ref_id: data.id,
    title: "Presentation: " + form.title,
    details: form.content || null,
    event_date: new Date(form.held_on + "T00:00:00").toISOString(),
  });
  return data;
}

// Gets the presentations of one academic year, newest first.
export async function listPresentations(yearId) {
  const { data, error } = await supabase
    .from("presentations")
    .select("*")
    .eq("academic_year_id", yearId)
    .order("held_on", { ascending: false });
  if (error) throw error;
  return data;
}

// Gets the saved marks of one presentation.
export async function getPresentationMarks(presentationId) {
  const { data, error } = await supabase
    .from("presentation_marks")
    .select("student_id, marks, presentation_group")
    .eq("presentation_id", presentationId);
  if (error) throw error;
  return data;
}

// Saves many marks at once. rows = [{ student_id, marks }]. Existing marks are updated.
export async function savePresentationMarks(presentationId, rows) {
  const records = rows.map((r) => ({
    presentation_id: presentationId,
    student_id: r.student_id,
    marks: r.marks,
    presentation_group: r.presentation_group || null,
  }));
  const { error } = await supabase.from("presentation_marks").upsert(records, { onConflict: "presentation_id,student_id" });
  if (error) throw error;
}

// ---------- Hostel and college tests ----------
// type is "hostel" or "college"

// Returns the label for a test type, like "Hostel test".
export function testLabel(type) {
  return TEST_TABLES[type].label;
}

// Creates a test and its notification.
// form = { academic_year_id, title, subject_id, held_on, total_marks }
export async function createTest(type, form, wardenId, userId) {
  const cfg = TEST_TABLES[type];
  const categoryId = await getCategoryId(cfg.category);
  const { data, error } = await supabase
    .from(cfg.tests)
    .insert({ ...form, category_id: categoryId, created_by: wardenId })
    .select()
    .single();
  if (error) throw error;
  await createNotification({
    created_by: userId,
    type: cfg.notifType,
    ref_id: data.id,
    title: cfg.label + ": " + form.title,
    details: null,
    event_date: new Date(form.held_on + "T00:00:00").toISOString(),
  });
  return data;
}

// Gets the tests of one type and academic year, newest first.
export async function listTests(type, yearId) {
  const { data, error } = await supabase
    .from(TEST_TABLES[type].tests)
    .select("*, subjects(id, code, name), monthly_tests(id, title)")
    .eq("academic_year_id", yearId)
    .order("held_on", { ascending: false });
  if (error) throw error;
  return data;
}

// Creates a monthly test and one subject test row for each subject total.
export async function createMonthlyTest(type, form, subjectTotals, wardenId, userId) {
  const categoryId = await getCategoryId(TEST_TABLES[type].category);
  const monthly = await supabase
    .from("monthly_tests")
    .insert({ ...form, test_type: type, created_by: wardenId })
    .select("id")
    .single();
  if (monthly.error) throw monthly.error;

  const testRows = subjectTotals.map((row) => ({
    academic_year_id: form.academic_year_id,
    title: form.title,
    held_on: form.held_on,
    total_marks: row.total_marks,
    subject_id: row.subject_id,
    monthly_test_id: monthly.data.id,
    category_id: categoryId,
    created_by: wardenId,
  }));
  const created = await supabase.from(TEST_TABLES[type].tests).insert(testRows);
  if (created.error) throw created.error;

  await createNotification({
    created_by: userId,
    type: TEST_TABLES[type].notifType,
    ref_id: monthly.data.id,
    title: TEST_TABLES[type].label + ": " + form.title,
    details: "Monthly test",
    event_date: new Date(form.held_on + "T00:00:00").toISOString(),
  });
  return monthly.data;
}

// Gets monthly tests of one type and academic year.
export async function listMonthlyTests(type, yearId) {
  const { data, error } = await supabase
    .from("monthly_tests")
    .select("id, title, held_on")
    .eq("test_type", type)
    .eq("academic_year_id", yearId)
    .order("held_on", { ascending: false });
  if (error) throw error;
  return data;
}

// Gets the subject test rows belonging to one monthly test.
export async function listMonthlyTestSubjects(type, monthlyTestId) {
  const { data, error } = await supabase
    .from(TEST_TABLES[type].tests)
    .select("id, subject_id, total_marks, subjects(id, code, name)")
    .eq("monthly_test_id", monthlyTestId)
    .order("subject_id");
  if (error) throw error;
  return data;
}

// Saves imported results for several subject test rows.
export async function saveMonthlyTestResults(type, rows) {
  const records = rows.map((row) => ({
    test_id: row.test_id,
    subject_id: row.subject_id,
    student_id: row.student_id,
    marks: row.marks,
  }));
  const { error } = await supabase
    .from(TEST_TABLES[type].results)
    .upsert(records, { onConflict: "test_id,student_id,subject_id" });
  if (error) throw error;
}

// Gets the saved results of one test and subject.
export async function getTestResults(type, testId, subjectId) {
  let query = supabase
    .from(TEST_TABLES[type].results)
    .select("student_id, marks")
    .eq("test_id", testId)
    .eq("subject_id", subjectId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// Saves many test results at once. rows = [{ student_id, marks }].
export async function saveTestResults(type, testId, subjectId, rows) {
  const records = rows.map((r) => ({ test_id: testId, subject_id: subjectId, student_id: r.student_id, marks: r.marks }));
  const { error } = await supabase.from(TEST_TABLES[type].results).upsert(records, { onConflict: "test_id,student_id,subject_id" });
  if (error) throw error;
}

// Gets all subjects.
export async function listSubjects() {
  const { data, error } = await supabase.from("subjects").select("id, code, name").order("name");
  if (error) throw error;
  return data;
}

// Gets the subjects assigned to each group and year.
export async function listGroupSubjects() {
  const { data, error } = await supabase.from("group_subjects").select("study_group_id, year_level, subject_id");
  if (error) throw error;
  return data;
}

// ---------- Discipline ----------

// Adds one discipline mark. form = { academic_year_id, student_id, marks, reason, given_on }
export async function addDisciplineMark(form, wardenId) {
  const categoryId = await getCategoryId("Discipline");
  const { error } = await supabase.from("discipline_marks").insert({ ...form, category_id: categoryId, warden_id: wardenId });
  if (error) throw error;
}

// Gets the discipline entries of one academic year with the student's name.
export async function listDisciplineMarks(yearId) {
  const { data, error } = await supabase
    .from("discipline_marks")
    .select("id, marks, reason, given_on, students(roll_no, users(full_name))")
    .eq("academic_year_id", yearId)
    .order("given_on", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return data;
}
