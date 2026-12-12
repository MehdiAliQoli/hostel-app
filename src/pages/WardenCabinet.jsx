import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useAuth } from "../context/AuthContext";
import {
  getCabinetByMonth, createCabinet, setReviewOpen, getCabinetMembers, listPositions,
  assignMember, removeMember, getWardenRatings, saveWardenRating, logPdfExport,
} from "../api/cabinet";
import { getCurrentYear, listActiveStudents } from "../api/performance";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { thisMonth } from "../lib/format";

// Warden page: choose a month, create the cabinet, assign students, allow reviews,
// rate members and download the cabinet PDF.
export default function WardenCabinet() {
  const { profile } = useAuth();
  const [params] = useSearchParams();
  const [month, setMonth] = useState(params.get("month") || thisMonth());   // "YYYY-MM"
  const [cabinet, setCabinet] = useState(null);
  const [members, setMembers] = useState([]);
  const [positions, setPositions] = useState([]);
  const [students, setStudents] = useState([]);
  const [picks, setPicks] = useState({});        // positionId -> chosen studentId
  const [ratings, setRatings] = useState({});    // memberId -> { score, comment }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads the fixed lists (positions and students) once.
  useEffect(() => {
    async function loadLists() {
      try {
        setPositions(await listPositions());
        setStudents(await listActiveStudents());
      } catch (err) {
        console.error("Load lists failed:", err);
        setError("Could not load positions or students: " + err.message);
      }
    }
    loadLists();
  }, []);

  // Loads the cabinet of the chosen month: members, picks and my ratings.
  async function loadCabinet() {
    setLoading(true);
    setError("");
    try {
      const c = await getCabinetByMonth(month + "-01");
      setCabinet(c);
      if (c) {
        const m = await getCabinetMembers(c.id);
        setMembers(m);
        const p = {};
        m.forEach((x) => { p[x.position_id] = String(x.student_id); });
        setPicks(p);
        const r = {};
        const saved = await getWardenRatings(c.id, profile.warden_id);
        saved.forEach((x) => { r[x.cabinet_member_id] = { score: String(x.score), comment: x.comment || "" }; });
        setRatings(r);
      } else {
        setMembers([]);
        setPicks({});
        setRatings({});
      }
    } catch (err) {
      console.error("Load cabinet failed:", err);
      setError("Could not load the cabinet: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { loadCabinet(); }, [month]);

  // Creates the cabinet for the chosen month in the current academic year.
  async function handleCreate() {
    setError("");
    setMessage("");
    try {
      const year = await getCurrentYear();
      if (!year) return setError("There is no current academic year. Ask the admin to create one.");
      await createCabinet(year.id, month + "-01", profile.warden_id);
      setMessage("Cabinet created. Now assign a student to each position.");
      await loadCabinet();
    } catch (err) {
      console.error("Create cabinet failed:", err);
      setError("Could not create the cabinet: " + err.message);
    }
  }

  // Switches "Allow reviews" on or off.
  async function handleToggleReviews() {
    setError("");
    try {
      await setReviewOpen(cabinet.id, !cabinet.review_open);
      setCabinet({ ...cabinet, review_open: !cabinet.review_open });
    } catch (err) {
      console.error("Toggle reviews failed:", err);
      setError("Could not change the review setting: " + err.message);
    }
  }

  // Saves the student chosen for one position.
  async function handleAssign(positionId) {
    setError("");
    setMessage("");
    if (!picks[positionId]) return setError("Choose a student first.");
    try {
      await assignMember(cabinet.id, positionId, Number(picks[positionId]));
      setMessage("Position saved.");
      await loadCabinet();
    } catch (err) {
      console.error("Assign member failed:", err);
      setError("Could not save the position: " + err.message);
    }
  }

  // Removes the student from one position.
  async function handleRemove(memberId) {
    setError("");
    try {
      await removeMember(memberId);
      await loadCabinet();
    } catch (err) {
      console.error("Remove member failed:", err);
      setError("Could not remove the member: " + err.message);
    }
  }

  // Saves the warden's rating (1 to 5) of one member.
  async function handleRate(memberId) {
    setError("");
    setMessage("");
    const r = ratings[memberId] || {};
    if (!r.score) return setError("Choose a score from 1 to 5.");
    try {
      await saveWardenRating(memberId, profile.warden_id, Number(r.score), r.comment);
      setMessage("Rating saved.");
    } catch (err) {
      console.error("Save rating failed:", err);
      setError("Could not save the rating: " + err.message);
    }
  }

  // Creates the cabinet PDF, downloads it and saves a row in cabinet_pdf_exports.
  async function handleDownloadPdf() {
    setError("");
    setMessage("");
    try {
      const doc = new jsPDF();
      doc.setFontSize(22);
      doc.text("Meezan Hostel Karachi", 14, 20);
      doc.setFontSize(14);
      const label = new Date(month + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
      doc.text("Cabinet for " + label, 14, 30);
      autoTable(doc, {
        startY: 38,
        head: [["Position", "Name", "Roll no"]],
        body: members.map((m) => [m.position_name, m.student_name, m.roll_no]),
        headStyles: { fillColor: [14, 74, 69] },
      });
      const fileName = "meezan-hostel-cabinet-" + month + ".pdf";
      doc.save(fileName);
      await logPdfExport(cabinet.id, profile.user_id, fileName);
      setMessage("PDF downloaded.");
    } catch (err) {
      console.error("PDF failed:", err);
      setError("Could not create the PDF: " + err.message);
    }
  }

  return (
    <div className="page">
      <h1>Cabinet</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {!profile.warden_id && <div className="notice error">Your account has no warden profile.</div>}

      <label style={{ maxWidth: 240, marginBottom: "1rem" }}>
        Month
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </label>

      {loading && <Loading />}
      {!loading && !cabinet && (
        <div className="card">
          <p>There is no cabinet for this month yet.</p>
          <button className="btn" onClick={handleCreate}>Create cabinet</button>
        </div>
      )}
      {!loading && positions.length === 0 && (
        <div className="notice error">No cabinet positions exist yet. Add them in the database (see supabase_additions.sql, section 6).</div>
      )}

      {!loading && cabinet && (
        <>
          <div className="row">
            <button className="btn secondary" onClick={handleToggleReviews}>
              {cabinet.review_open ? "Close reviews" : "Allow reviews"}
            </button>
            <span className={cabinet.review_open ? "winner" : "muted"}>
              Student reviews are {cabinet.review_open ? "open" : "closed"}.
            </span>
            <button className="btn" onClick={handleDownloadPdf} disabled={members.length === 0}>Download PDF</button>
          </div>

          {positions.map((pos) => {
            const member = members.find((m) => m.position_id === pos.id);
            const rating = member ? ratings[member.member_id] || {} : {};
            return (
              <div className="card" key={pos.id}>
                <h3>{pos.name}</h3>
                <div className="row">
                  <label>Student
                    <select value={picks[pos.id] || ""} onChange={(e) => setPicks({ ...picks, [pos.id]: e.target.value })}>
                      <option value="">Choose a student</option>
                      {students.map((s) => <option key={s.id} value={s.id}>{s.roll_no} - {s.users.full_name}</option>)}
                    </select>
                  </label>
                  <button className="btn" onClick={() => handleAssign(pos.id)}>Save</button>
                  {member && <button className="btn secondary" onClick={() => handleRemove(member.member_id)}>Remove</button>}
                </div>

                {member && (
                  <div className="row">
                    <label>My rating (1 to 5)
                      <select
                        value={rating.score || ""}
                        onChange={(e) => setRatings({ ...ratings, [member.member_id]: { ...rating, score: e.target.value } })}
                      >
                        <option value="">Choose</option>
                        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <label style={{ flex: 1, minWidth: 220 }}>Comment
                      <input
                        value={rating.comment || ""}
                        onChange={(e) => setRatings({ ...ratings, [member.member_id]: { ...rating, comment: e.target.value } })}
                      />
                    </label>
                    <button className="btn secondary" onClick={() => handleRate(member.member_id)}>Save rating</button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
