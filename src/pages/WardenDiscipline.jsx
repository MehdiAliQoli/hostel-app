import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getCurrentYear, listActiveStudents, addDisciplineMark, listDisciplineMarks } from "../api/performance";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { fmtDate } from "../lib/format";

// Today as "YYYY-MM-DD" for the date box default.
function today() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Warden page: give a discipline mark (negative = penalty) and see past entries.
export default function WardenDiscipline() {
  const { profile } = useAuth();
  const [year, setYear] = useState(null);
  const [students, setStudents] = useState([]);
  const [entries, setEntries] = useState([]);
  const [form, setForm] = useState({ student_id: "", marks: "", reason: "", given_on: today() });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads the current year, the students and the past entries.
  async function load() {
    try {
      const y = await getCurrentYear();
      setYear(y);
      setStudents(await listActiveStudents());
      if (y) setEntries(await listDisciplineMarks(y.id));
    } catch (err) {
      console.error("Load failed:", err);
      setError("Could not load data: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Saves one discipline mark.
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!year) return setError("There is no current academic year. Ask the admin to create one.");
    if (!profile.warden_id) return setError("Your account has no warden profile.");
    if (Number.isNaN(Number(form.marks)) || form.marks === "") return setError("Enter the marks as a number.");
    try {
      await addDisciplineMark(
        { academic_year_id: year.id, student_id: Number(form.student_id), marks: Number(form.marks), reason: form.reason || null, given_on: form.given_on },
        profile.warden_id
      );
      setMessage("Discipline mark saved.");
      setForm({ ...form, student_id: "", marks: "", reason: "" });
      setEntries(await listDisciplineMarks(year.id));
    } catch (err) {
      console.error("Save discipline failed:", err);
      setError("Could not save: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>Discipline marks</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {!year && <div className="notice error">There is no current academic year. Ask the admin to create one.</div>}

      <div className="card">
        <form className="form-stack" onSubmit={handleSubmit}>
          <label>Student
            <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} required>
              <option value="">Choose a student</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.roll_no} - {s.users.full_name}</option>)}
            </select>
          </label>
          <div className="row">
            <label>Marks (use a minus sign for a penalty)
              <input type="number" step="0.01" value={form.marks} onChange={(e) => setForm({ ...form, marks: e.target.value })} required />
            </label>
            <label>Date<input type="date" value={form.given_on} onChange={(e) => setForm({ ...form, given_on: e.target.value })} required /></label>
          </div>
          <label>Reason<textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></label>
          <button className="btn" type="submit">Save discipline mark</button>
        </form>
      </div>

      <h2>Past entries this year</h2>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Date</th><th>Roll no</th><th>Name</th><th>Marks</th><th>Reason</th></tr></thead>
          <tbody>
            {entries.length === 0 && <tr><td colSpan="5" className="muted">No entries yet.</td></tr>}
            {entries.map((en) => (
              <tr key={en.id}>
                <td>{fmtDate(en.given_on)}</td>
                <td>{en.students?.roll_no}</td>
                <td>{en.students?.users?.full_name}</td>
                <td>{en.marks}</td>
                <td className="pre">{en.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
