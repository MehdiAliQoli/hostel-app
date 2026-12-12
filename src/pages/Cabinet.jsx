import { useEffect, useState } from "react";
import { getCabinetByMonth, getCabinetMembers, submitReview } from "../api/cabinet";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

// First day of this month as "YYYY-MM-01".
function monthStartOfToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01";
}

// Student page: this month's cabinet, and the review form when the warden opens reviews.
// Scores and other students' reviews are never loaded here.
export default function Cabinet() {
  const [cabinet, setCabinet] = useState(null);
  const [members, setMembers] = useState([]);
  const [forms, setForms] = useState({});          // memberId -> { score, comment }
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads this month's cabinet and its members.
  async function load() {
    try {
      const c = await getCabinetByMonth(monthStartOfToday());
      setCabinet(c);
      if (c) setMembers(await getCabinetMembers(c.id));
    } catch (err) {
      console.error("Load cabinet failed:", err);
      setError("Could not load the cabinet: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Updates the score or comment typed for one member.
  function setField(memberId, field, value) {
    setForms({ ...forms, [memberId]: { ...(forms[memberId] || {}), [field]: value } });
  }

  // Sends the review of one member.
  async function handleReview(memberId) {
    setError("");
    setMessage("");
    const form = forms[memberId] || {};
    if (!form.score) return setError("Choose a score from 1 to 5.");
    setBusyId(memberId);
    try {
      await submitReview(memberId, Number(form.score), form.comment || null);
      setMessage("Your review was sent.");
      setMembers(await getCabinetMembers(cabinet.id));
    } catch (err) {
      console.error("Submit review failed:", err);
      setError("Could not send the review: " + err.message);
    }
    setBusyId(null);
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>This month's cabinet</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {!error && !cabinet && <p className="muted">The cabinet for this month has not been announced yet.</p>}
      {cabinet && members.length === 0 && <p className="muted">No members have been added to this cabinet yet.</p>}
      {cabinet && cabinet.review_open && members.length > 0 && (
        <p className="muted">Reviews are open. Your score and comment are private. You can review each member once.</p>
      )}

      {members.map((m) => (
        <div className="card" key={m.member_id}>
          <strong>{m.position_name}</strong>
          <div>{m.student_name} <span className="muted">({m.roll_no})</span></div>

          {cabinet.review_open && m.is_me && <p className="muted">You cannot review yourself.</p>}
          {cabinet.review_open && !m.is_me && m.i_reviewed && <p className="winner">Already reviewed</p>}
          {cabinet.review_open && !m.is_me && !m.i_reviewed && (
            <div className="form-stack" style={{ marginTop: "0.6rem" }}>
              <label>Score (1 to 5)
                <select value={forms[m.member_id]?.score || ""} onChange={(e) => setField(m.member_id, "score", e.target.value)}>
                  <option value="">Choose</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label>Comment
                <textarea value={forms[m.member_id]?.comment || ""} onChange={(e) => setField(m.member_id, "comment", e.target.value)} />
              </label>
              <button className="btn" onClick={() => handleReview(m.member_id)} disabled={busyId === m.member_id}>
                {busyId === m.member_id ? "Sending..." : "Send review"}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
