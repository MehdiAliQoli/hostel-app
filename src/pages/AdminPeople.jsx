import { useEffect, useState } from "react";
import { listStudents, listWardens, listStudyGroups, updateStudent } from "../api/admin";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

// Admin page: list students and wardens, edit a student's room, batch, year, group and active status.
// New accounts are created only with scripts/create_users.js.
export default function AdminPeople() {
  const [students, setStudents] = useState([]);
  const [wardens, setWardens] = useState([]);
  const [groups, setGroups] = useState([]);
  const [edits, setEdits] = useState({});       // studentId -> editable student fields
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads students and wardens.
  async function load() {
    try {
      setStudents(await listStudents());
      setWardens(await listWardens());
      setGroups(await listStudyGroups());
      setEdits({});
    } catch (err) {
      console.error("Load people failed:", err);
      setError("Could not load people: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Changes one field of a student in the edit boxes (not saved yet).
  function setEdit(student, field, value) {
    const current = edits[student.id] || { room_no: student.room_no || "", batch: student.batch || "", year_level: student.year_level, study_group_id: student.study_group_id, is_active: student.is_active };
    setEdits({ ...edits, [student.id]: { ...current, [field]: value } });
  }

  // Saves the changes of one student.
  async function handleSave(student) {
    setError("");
    setMessage("");
    const e = edits[student.id];
    if (!e) return;
    try {
      await updateStudent(student.id, { room_no: e.room_no || null, batch: e.batch || null, year_level: Number(e.year_level), study_group_id: e.study_group_id, is_active: e.is_active });
      setMessage(`Saved ${student.users.full_name}.`);
      await load();
    } catch (err) {
      console.error("Update student failed:", err);
      setError("Could not save: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  const term = search.trim().toLowerCase();
  const shown = students.filter((s) => !term || s.users.full_name.toLowerCase().includes(term) || s.roll_no.toLowerCase().includes(term));

  return (
    <div className="page">
      <h1>People</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}

      <h2>Students</h2>
      <input className="search" placeholder="Search by name or roll no" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Roll no</th><th>Name</th><th>Room</th><th>Batch</th><th>Year</th><th>Group</th><th>Active</th><th></th></tr></thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan="8" className="muted">No students found.</td></tr>}
            {shown.map((s) => {
              const e = edits[s.id] || { room_no: s.room_no || "", batch: s.batch || "", year_level: s.year_level, study_group_id: s.study_group_id, is_active: s.is_active };
              return (
                <tr key={s.id}>
                  <td>{s.roll_no}</td>
                  <td>{s.users.full_name}</td>
                  <td><input value={e.room_no} onChange={(ev) => setEdit(s, "room_no", ev.target.value)} style={{ width: 90 }} /></td>
                  <td><input value={e.batch} onChange={(ev) => setEdit(s, "batch", ev.target.value)} style={{ width: 110 }} /></td>
                  <td><select value={e.year_level} onChange={(ev) => setEdit(s, "year_level", ev.target.value)}><option value="1">1</option><option value="2">2</option></select></td>
                  <td><select value={e.study_group_id} onChange={(ev) => setEdit(s, "study_group_id", ev.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></td>
                  <td><input type="checkbox" checked={e.is_active} onChange={(ev) => setEdit(s, "is_active", ev.target.checked)} /></td>
                  <td><button className="btn small" onClick={() => handleSave(s)} disabled={!edits[s.id]}>Save</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>Wardens and admins</h2>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Username</th><th>Name</th><th>Phone</th></tr></thead>
          <tbody>
            {wardens.length === 0 && <tr><td colSpan="3" className="muted">No wardens yet.</td></tr>}
            {wardens.map((w) => (
              <tr key={w.id}><td>{w.users.login_id}</td><td>{w.users.full_name}</td><td>{w.phone}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
