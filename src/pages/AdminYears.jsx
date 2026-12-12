import { useEffect, useState } from "react";
import { getAcademicYears } from "../api/performance";
import { createYear, setCurrentYear } from "../api/admin";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { fmtDate } from "../lib/format";

// Admin page: create academic years and choose the current one.
export default function AdminYears() {
  const [years, setYears] = useState([]);
  const [form, setForm] = useState({ name: "", start_date: "", end_date: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads all academic years.
  async function load() {
    try {
      setYears(await getAcademicYears());
    } catch (err) {
      console.error("Load years failed:", err);
      setError("Could not load academic years: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Creates a new academic year.
  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (form.end_date <= form.start_date) return setError("The end date must be after the start date.");
    try {
      await createYear(form);
      setForm({ name: "", start_date: "", end_date: "" });
      setMessage("Academic year created.");
      await load();
    } catch (err) {
      console.error("Create year failed:", err);
      setError("Could not create the year: " + err.message);
    }
  }

  // Marks one year as the current year.
  async function handleMakeCurrent(id) {
    setError("");
    setMessage("");
    try {
      await setCurrentYear(id);
      setMessage("Current year changed.");
      await load();
    } catch (err) {
      console.error("Set current failed:", err);
      setError("Could not change the current year: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>Academic years</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}

      <div className="card">
        <form className="form-stack" onSubmit={handleCreate}>
          <label>Name (for example 2026-27)<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <div className="row">
            <label>Start date<input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required /></label>
            <label>End date<input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required /></label>
          </div>
          <button className="btn" type="submit">Create academic year</button>
        </form>
      </div>

      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Name</th><th>Start</th><th>End</th><th>Current</th><th></th></tr></thead>
          <tbody>
            {years.length === 0 && <tr><td colSpan="5" className="muted">No academic years yet.</td></tr>}
            {years.map((y) => (
              <tr key={y.id}>
                <td>{y.name}</td>
                <td>{fmtDate(y.start_date)}</td>
                <td>{fmtDate(y.end_date)}</td>
                <td>{y.is_current ? "Yes" : ""}</td>
                <td>{!y.is_current && <button className="btn small" onClick={() => handleMakeCurrent(y.id)}>Make current</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
