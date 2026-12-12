import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getAcademicYears } from "../api/performance";
import { getWeightage, saveWeightage } from "../api/admin";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

// Admin page: choose how much warden ratings and student reviews count (must total 100).
export default function AdminWeightage() {
  const { profile } = useAuth();
  const [years, setYears] = useState([]);
  const [yearId, setYearId] = useState("");
  const [warden, setWarden] = useState("");
  const [student, setStudent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads the academic years once.
  useEffect(() => {
    async function loadYears() {
      try {
        const list = await getAcademicYears();
        setYears(list);
        const current = list.find((y) => y.is_current) || list[0];
        if (current) setYearId(String(current.id));
      } catch (err) {
        console.error("Load years failed:", err);
        setError("Could not load academic years: " + err.message);
      }
      setLoading(false);
    }
    loadYears();
  }, []);

  // Loads the saved weights when the year changes.
  useEffect(() => {
    if (!yearId) return;
    async function loadWeights() {
      setMessage("");
      try {
        const w = await getWeightage(Number(yearId));
        setWarden(w ? String(w.warden_weight) : "");
        setStudent(w ? String(w.student_weight) : "");
      } catch (err) {
        console.error("Load weightage failed:", err);
        setError("Could not load the weightage: " + err.message);
      }
    }
    loadWeights();
  }, [yearId]);

  // Checks the two numbers add up to 100, then saves them.
  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    const w = Number(warden);
    const s = Number(student);
    if (Number.isNaN(w) || Number.isNaN(s) || w < 0 || s < 0) return setError("Enter both weights as numbers from 0 to 100.");
    if (Math.abs(w + s - 100) > 0.001) return setError(`The two weights must add up to 100. Right now they add up to ${w + s}.`);
    try {
      await saveWeightage(Number(yearId), w, s, profile.user_id);
      setMessage("Weightage saved.");
    } catch (err) {
      console.error("Save weightage failed:", err);
      setError("Could not save the weightage: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>Review weightage</h1>
      <p className="muted">Decides how the warden's rating and the students' reviews are combined for the yearly awards.</p>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {years.length === 0 && <div className="notice error">Create an academic year first.</div>}
      {years.length > 0 && (
        <form className="form-stack" onSubmit={handleSave}>
          <label>Academic year
            <select value={yearId} onChange={(e) => setYearId(e.target.value)}>
              {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </label>
          <label>Warden weight (%)
            <input type="number" min="0" max="100" step="0.01" value={warden} onChange={(e) => setWarden(e.target.value)} required />
          </label>
          <label>Student weight (%)
            <input type="number" min="0" max="100" step="0.01" value={student} onChange={(e) => setStudent(e.target.value)} required />
          </label>
          <button className="btn" type="submit">Save weightage</button>
        </form>
      )}
    </div>
  );
}
