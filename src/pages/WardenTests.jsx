import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  getCurrentYear, listTests, createTest, createMonthlyTest, listActiveStudents,
  getTestResults, saveTestResults, saveMonthlyTestResults, testLabel,
  listSubjects, listGroupSubjects, listMonthlyTests, listMonthlyTestSubjects,
} from "../api/performance";
import MarksEntry from "../components/MarksEntry";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { fmtDate } from "../lib/format";

// Warden page: create subject tests or monthly tests and enter their marks.
export default function WardenTests() {
  const { profile } = useAuth();
  const [type, setType] = useState("hostel");
  const [year, setYear] = useState(null);
  const [tests, setTests] = useState([]);
  const [monthlyTests, setMonthlyTests] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [groupSubjects, setGroupSubjects] = useState([]);
  const [entryMode, setEntryMode] = useState("one");
  const [yearLevel, setYearLevel] = useState("1");
  const [selectedTest, setSelectedTest] = useState(null);
  const [selectedMonthly, setSelectedMonthly] = useState(null);
  const [monthlySubjects, setMonthlySubjects] = useState([]);
  const [subjectId, setSubjectId] = useState("");
  const [initial, setInitial] = useState({});
  const [formMode, setFormMode] = useState("one");
  const [form, setForm] = useState({ title: "", subject_id: "", held_on: "", total_marks: "" });
  const [subjectTotals, setSubjectTotals] = useState({});
  const [includedSubjectIds, setIncludedSubjectIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMarks, setLoadingMarks] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads the current year, students, subjects and subject assignments.
  useEffect(() => {
    async function start() {
      try {
        const currentYear = await getCurrentYear();
        const [studentRows, subjectRows, groupSubjectRows] = await Promise.all([
          listActiveStudents(), listSubjects(), listGroupSubjects(),
        ]);
        setYear(currentYear);
        setStudents(studentRows);
        setSubjects(subjectRows);
        setGroupSubjects(groupSubjectRows);
        setIncludedSubjectIds(subjectRows.map((subject) => String(subject.id)));
      } catch (err) {
        console.error("Load failed:", err);
        setError("Could not load data: " + err.message);
      }
      setLoading(false);
    }
    start();
  }, []);

  // Loads both single-subject and monthly tests for the selected type and year.
  useEffect(() => {
    async function loadTests() {
      setSelectedTest(null);
      setSelectedMonthly(null);
      setMonthlySubjects([]);
      setInitial({});
      if (!year) return;
      try {
        const [testRows, monthlyRows] = await Promise.all([
          listTests(type, year.id), listMonthlyTests(type, year.id),
        ]);
        setTests(testRows);
        setMonthlyTests(monthlyRows);
      } catch (err) {
        console.error("Load tests failed:", err);
        setError("Could not load tests: " + err.message);
      }
    }
    loadTests();
  }, [type, year]);

  // Gets every subject available for a monthly test.
  const monthlySubjectOptions = useMemo(() => subjects, [subjects]);

  // Gets active students in the selected year.
  const yearStudents = useMemo(
    () => students.filter((student) => Number(student.year_level) === Number(yearLevel)),
    [students, yearLevel]
  );

  // Finds students whose group and year study one subject.
  function studentsForSubject(subjectValue) {
    const allowed = new Set(
      groupSubjects
        .filter((row) => String(row.subject_id) === String(subjectValue) && Number(row.year_level) === Number(yearLevel))
        .map((row) => String(row.study_group_id))
    );
    return yearStudents.filter((student) => allowed.has(String(student.study_group_id)));
  }

  // Includes or removes one subject from the next monthly test.
  function toggleMonthlySubject(subjectIdValue) {
    const value = String(subjectIdValue);
    setIncludedSubjectIds((current) => (
      current.includes(value) ? current.filter((id) => id !== value) : [...current, value]
    ));
  }

  // Creates either one subject test or all subject tests in a monthly test.
  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!year) return setError("There is no current academic year. Ask the admin to create one.");
    if (!profile.warden_id) return setError("Your account has no warden profile.");
    try {
      if (formMode === "one") {
        if (!form.subject_id) return setError("Choose a subject.");
        if (Number(form.total_marks) <= 0) return setError("Total marks must be more than 0.");
        await createTest(
          type,
          {
            academic_year_id: year.id,
            title: form.title,
            subject_id: form.subject_id,
            held_on: form.held_on,
            total_marks: Number(form.total_marks),
          },
          profile.warden_id,
          profile.user_id
        );
      } else {
        const includedSubjects = monthlySubjectOptions.filter((subject) => includedSubjectIds.includes(String(subject.id)));
        if (includedSubjects.length === 0) return setError("Select at least one subject.");
        const totals = includedSubjects.map((subject) => ({
          subject_id: subject.id,
          total_marks: Number(subjectTotals[subject.id]),
        }));
        if (totals.some((row) => !Number.isFinite(row.total_marks) || row.total_marks <= 0)) {
          return setError("Enter a total marks value greater than 0 for every subject.");
        }
        await createMonthlyTest(
          type,
          { academic_year_id: year.id, title: form.title, held_on: form.held_on },
          totals,
          profile.warden_id,
          profile.user_id
        );
      }
      setForm({ title: "", subject_id: "", held_on: "", total_marks: "" });
      setSubjectTotals({});
      setIncludedSubjectIds(monthlySubjectOptions.map((subject) => String(subject.id)));
      setMessage(testLabel(type) + " created and added to the events.");
      setTests(await listTests(type, year.id));
      setMonthlyTests(await listMonthlyTests(type, year.id));
    } catch (err) {
      console.error("Create test failed:", err);
      setError("Could not create the test: " + err.message);
    }
  }

  // Opens one subject test and loads its saved results.
  async function openTest(test) {
    setError("");
    setEntryMode("one");
    setSelectedTest(test);
    setSelectedMonthly(null);
    const nextSubjectId = test.subject_id || "";
    setSubjectId(String(nextSubjectId));
    if (!nextSubjectId) {
      setInitial({});
      return;
    }
    await loadTestResults(test, nextSubjectId);
  }

  // Loads saved results for one test and subject.
  async function loadTestResults(test, selectedSubjectId) {
    setLoadingMarks(true);
    setError("");
    setInitial({});
    try {
      const rows = await getTestResults(type, test.id, selectedSubjectId);
      const map = {};
      rows.forEach((row) => { map[row.student_id] = row.marks; });
      setInitial(map);
    } catch (err) {
      console.error("Load results failed:", err);
      setError("Could not load marks: " + err.message);
    }
    setLoadingMarks(false);
  }

  // Opens a monthly test and loads all of its subject test rows.
  async function openMonthlyTest(monthlyTest) {
    setError("");
    setEntryMode("whole");
    setSelectedTest(null);
    setSelectedMonthly(monthlyTest);
    setMonthlySubjects([]);
    try {
      setMonthlySubjects(await listMonthlyTestSubjects(type, monthlyTest.id));
    } catch (err) {
      console.error("Load monthly subjects failed:", err);
      setError("Could not load monthly subjects: " + err.message);
    }
  }

  // Imports one CSV row per student and saves marks for all valid group subjects.
  async function handleMonthlyCsv(event) {
    const file = event.target.files[0];
    event.target.value = "";
    setError("");
    setMessage("");
    if (!file || !selectedMonthly) return;
    try {
      const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
      if (lines.length < 2) throw new Error("The CSV must contain a header and at least one student row.");
      const headers = lines[0].split(",").map((cell) => cell.trim().toLowerCase());
      const erpIndex = headers.indexOf("erp");
      if (erpIndex === -1) throw new Error("The CSV header must contain erp.");
      const studentsByErp = new Map(yearStudents.map((student) => [String(student.roll_no).trim(), student]));
      const seen = new Set();
      const records = [];
      for (let index = 1; index < lines.length; index += 1) {
        const cells = lines[index].split(",").map((cell) => cell.trim());
        const erp = cells[erpIndex] || "";
        if (!erp) throw new Error(`Row ${index + 1}: erp is required.`);
        if (seen.has(erp)) throw new Error(`Row ${index + 1}: duplicate erp ${erp}.`);
        const student = studentsByErp.get(erp);
        if (!student) throw new Error(`Row ${index + 1}: ${erp} is not an active student in year ${yearLevel}.`);
        seen.add(erp);
        monthlySubjects.forEach((subjectTest) => {
          const subject = subjectTest.subjects;
          const column = headers.indexOf(subject.code.toLowerCase());
          const nameColumn = headers.indexOf(subject.name.toLowerCase());
          const marksText = cells[column >= 0 ? column : nameColumn] || "";
          const allowed = groupSubjects.some((row) =>
            String(row.subject_id) === String(subject.id)
            && String(row.study_group_id) === String(student.study_group_id)
            && Number(row.year_level) === Number(student.year_level)
          );
          if (!allowed || marksText === "") return;
          const marks = Number(marksText);
          if (!Number.isFinite(marks) || marks < 0 || marks > Number(subjectTest.total_marks)) {
            throw new Error(`Row ${index + 1}: ${subject.name} marks for ${erp} must be between 0 and ${subjectTest.total_marks}.`);
          }
          records.push({ test_id: subjectTest.id, subject_id: subject.id, student_id: student.id, marks });
        });
      }
      if (records.length === 0) throw new Error("No matching subject marks were found in the CSV.");
      await saveMonthlyTestResults(type, records);
      setMessage(`Saved ${records.length} subject result(s) for ${seen.size} student(s).`);
    } catch (err) {
      console.error("Importing monthly marks failed:", err);
      setError("Could not import monthly marks: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>Tests</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {!year && <div className="notice error">There is no current academic year. Ask the admin to create one.</div>}

      <label style={{ maxWidth: 240, marginBottom: "1rem" }}>
        Test type
        <select value={type} onChange={(event) => setType(event.target.value)}>
          <option value="hostel">Hostel test</option>
          <option value="college">College test</option>
        </select>
      </label>

      <div className="card">
        <h3>New {testLabel(type).toLowerCase()}</h3>
        <label>Creation type
          <select value={formMode} onChange={(event) => setFormMode(event.target.value)}>
            <option value="one">One subject test</option>
            <option value="monthly">Whole monthly test</option>
          </select>
        </label>
        <form className="form-stack" onSubmit={handleCreate}>
          <label>Title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label>
          {formMode === "one" && (
            <>
              <label>Subject
                <select value={form.subject_id} onChange={(event) => setForm({ ...form, subject_id: event.target.value })} required>
                  <option value="">Choose a subject</option>
                  {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                </select>
              </label>
              <label>Total marks<input type="number" step="0.01" min="0.01" value={form.total_marks} onChange={(event) => setForm({ ...form, total_marks: event.target.value })} required /></label>
            </>
          )}
          {formMode === "monthly" && (
            <div className="form-stack">
              <strong>Subject total marks</strong>
              {monthlySubjectOptions.map((subject) => (
                <div className="subject-total-row" key={subject.id}>
                  <label className="subject-toggle">
                    <input
                      className="subject-checkbox"
                      type="checkbox"
                      checked={includedSubjectIds.includes(String(subject.id))}
                      onChange={() => toggleMonthlySubject(subject.id)}
                    />
                    {subject.name}
                  </label>
                  {includedSubjectIds.includes(String(subject.id)) && (
                    <label className="subject-marks">
                      Total marks
                      <input type="number" step="0.01" min="0.01" value={subjectTotals[subject.id] || ""} onChange={(event) => setSubjectTotals({ ...subjectTotals, [subject.id]: event.target.value })} required />
                    </label>
                  )}
                </div>
              ))}
            </div>
          )}
          <label>Date<input type="date" value={form.held_on} onChange={(event) => setForm({ ...form, held_on: event.target.value })} required /></label>
          <button className="btn" type="submit">Create test</button>
        </form>
      </div>

      <div className="card">
        <h3>Enter marks</h3>
        <div className="row">
          <label>Entry scope
            <select value={entryMode} onChange={(event) => setEntryMode(event.target.value)}>
              <option value="one">One selected test</option>
              <option value="whole">Whole monthly test</option>
            </select>
          </label>
          <label>Year
            <select value={yearLevel} onChange={(event) => setYearLevel(event.target.value)}>
              <option value="1">First year</option>
              <option value="2">Second year</option>
            </select>
          </label>
        </div>

        {entryMode === "one" && (
          <>
            <label>Test
              <select value={selectedTest ? selectedTest.id : ""} onChange={(event) => {
                const test = tests.find((row) => String(row.id) === event.target.value);
                if (test) openTest(test);
              }}>
                <option value="">Choose a test</option>
                {tests.map((test) => <option key={test.id} value={test.id}>{test.title}{test.subjects ? " - " + test.subjects.name : ""}</option>)}
              </select>
            </label>
            {selectedTest && !selectedTest.subject_id && (
              <label>Subject
                <select value={subjectId} onChange={(event) => {
                  setSubjectId(event.target.value);
                  loadTestResults(selectedTest, event.target.value);
                }}>
                  <option value="">Choose a subject</option>
                  {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                </select>
              </label>
            )}
            {selectedTest && subjectId && !loadingMarks && (
              <MarksEntry
                key={selectedTest.id + "-" + subjectId + "-" + yearLevel}
                students={studentsForSubject(subjectId)}
                initial={initial}
                totalMarks={selectedTest.total_marks}
                showStudentDetails
                csvIdColumn="erp"
                onSave={(rows) => saveTestResults(type, selectedTest.id, subjectId, rows)}
              />
            )}
            {selectedTest && subjectId && studentsForSubject(subjectId).length === 0 && (
              <p className="muted">No students in this subject for the selected year.</p>
            )}
          </>
        )}

        {entryMode === "whole" && (
          <>
            <label>Monthly test
              <select value={selectedMonthly ? selectedMonthly.id : ""} onChange={(event) => {
                const monthly = monthlyTests.find((row) => String(row.id) === event.target.value);
                if (monthly) openMonthlyTest(monthly);
              }}>
                <option value="">Choose a monthly test</option>
                {monthlyTests.map((monthly) => <option key={monthly.id} value={monthly.id}>{monthly.title} - {fmtDate(monthly.held_on)}</option>)}
              </select>
            </label>
            {selectedMonthly && (
              <>
                <p className="muted">CSV columns: <code>erp,{monthlySubjects.map((row) => row.subjects.code).join(",")}</code>. Unsupported subjects for a student's group are ignored.</p>
                <input type="file" accept=".csv,text/csv" onChange={handleMonthlyCsv} />
              </>
            )}
          </>
        )}
      </div>

      <h2>This year's {testLabel(type).toLowerCase()}s</h2>
      {tests.length === 0 && <p className="muted">No tests yet.</p>}
      {tests.map((test) => (
        <div key={test.id} className="card">
          <strong>{test.title}{test.subjects ? " - " + test.subjects.name : ""}</strong>
          <div className="muted">{fmtDate(test.held_on)}, out of {test.total_marks}</div>
        </div>
      ))}
    </div>
  );
}
