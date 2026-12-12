import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getAcademicYears } from "../api/performance";
import { getAwardScores, listAwards, saveAward } from "../api/admin";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { num } from "../lib/format";

// Admin page: award scores per position, best student highlighted, save the winner.
export default function AdminAwards() {
  const { profile } = useAuth();
  const [years, setYears] = useState([]);
  const [yearId, setYearId] = useState("");
  const [rows, setRows] = useState([]);
  const [awards, setAwards] = useState([]);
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
        else setLoading(false);
      } catch (err) {
        console.error("Load years failed:", err);
        setError("Could not load academic years: " + err.message);
        setLoading(false);
      }
    }
    loadYears();
  }, []);

  // Loads scores and saved awards when the year changes.
  async function loadScores() {
    if (!yearId) return;
    setLoading(true);
    setError("");
    try {
      setAwards(await listAwards(Number(yearId)));
      setRows(await getAwardScores(Number(yearId)));
    } catch (err) {
      console.error("Load awards failed:", err);
      setRows([]);
      setError(err.message);
    }
    setLoading(false);
  }
  useEffect(() => { loadScores(); }, [yearId]);

  // Saves the winner of one position as "Best <position>".
  async function handleSave(best) {
    setError("");
    setMessage("");
    try {
      await saveAward(
        {
          academic_year_id: Number(yearId),
          award_name: "Best " + best.position_name,
          position_id: best.position_id,
          student_id: best.student_id,
          final_score: best.final_score,
        },
        profile.user_id
      );
      setMessage(`Saved: Best ${best.position_name} is ${best.student_name}.`);
      setAwards(await listAwards(Number(yearId)));
    } catch (err) {
      console.error("Save award failed:", err);
      setError("Could not save the award: " + err.message);
    }
  }

  // Groups the rows by position.
  const positionIds = [...new Set(rows.map((r) => r.position_id))];

  return (
    <div className="page">
      <h1>Yearly awards</h1>
      <label style={{ maxWidth: 240, marginBottom: "1rem" }}>Academic year
        <select value={yearId} onChange={(e) => setYearId(e.target.value)}>
          {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
        </select>
      </label>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {loading && <Loading />}
      {!loading && !error && rows.length === 0 && <p className="muted">No cabinet members for this year yet.</p>}

      {!loading && positionIds.map((pid) => {
        const list = rows.filter((r) => r.position_id === pid);
        const best = list.find((r) => r.final_score !== null);   // rows are sorted best first
        const saved = awards.find((a) => a.position_id === pid);
        return (
          <div className="card" key={pid}>
            <h3>{list[0].position_name}</h3>
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>Student</th><th>Warden avg</th><th>Student avg</th><th>Reviews</th><th>Final score</th></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.student_id} className={best && r.student_id === best.student_id ? "highlight" : ""}>
                      <td>{r.student_name}</td>
                      <td>{num(r.avg_warden)}</td>
                      <td>{num(r.avg_student)}</td>
                      <td>{r.review_count}</td>
                      <td>{num(r.final_score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {best ? (
              <button className="btn" onClick={() => handleSave(best)}>Save {best.student_name} as winner</button>
            ) : (
              <p className="muted">No final score yet. It needs both a warden rating and student reviews.</p>
            )}
            {saved && <p className="winner">Saved winner for this award.</p>}
          </div>
        );
      })}
    </div>
  );
}
