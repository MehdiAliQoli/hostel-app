import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  listPolls, createPoll, setPollStatus, getCandidates, addCandidate, removeCandidate,
  closePoll, setWinner, getResults,
} from "../api/polls";
import { listPositions, listCabinets } from "../api/cabinet";
import { listActiveStudents } from "../api/performance";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

// Warden page: create polls, add candidates, open and close them, see results.
export default function WardenPolls() {
  const { profile } = useAuth();
  const [polls, setPolls] = useState([]);
  const [positions, setPositions] = useState([]);
  const [cabinets, setCabinets] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ title: "", position_id: "", cabinet_id: "" });
  const [selectedId, setSelectedId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [results, setResults] = useState([]);
  const [newCandidate, setNewCandidate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads polls and the dropdown lists.
  async function load() {
    try {
      setPolls(await listPolls());
      setPositions(await listPositions());
      setCabinets(await listCabinets());
      setStudents(await listActiveStudents());
    } catch (err) {
      console.error("Load polls failed:", err);
      setError("Could not load polls: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Loads the candidates and the current vote counts of one poll.
  async function selectPoll(pollId) {
    setSelectedId(pollId);
    setError("");
    try {
      setCandidates(await getCandidates(pollId));
      setResults(await getResults(pollId));
    } catch (err) {
      console.error("Load poll details failed:", err);
      setError("Could not load the poll: " + err.message);
    }
  }

  // Creates a new poll (draft).
  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!profile.warden_id) return setError("Your account has no warden profile.");
    try {
      const created = await createPoll(
        { title: form.title, position_id: Number(form.position_id), cabinet_id: form.cabinet_id ? Number(form.cabinet_id) : null },
        profile.warden_id
      );
      setForm({ title: "", position_id: "", cabinet_id: "" });
      setMessage("Poll created. Add candidates, then open it.");
      setPolls(await listPolls());
      await selectPoll(created.id);
    } catch (err) {
      console.error("Create poll failed:", err);
      setError("Could not create the poll: " + err.message);
    }
  }

  // Adds the chosen student as a candidate.
  async function handleAddCandidate() {
    setError("");
    if (!newCandidate) return setError("Choose a student first.");
    try {
      await addCandidate(selectedId, Number(newCandidate));
      setNewCandidate("");
      await selectPoll(selectedId);
    } catch (err) {
      console.error("Add candidate failed:", err);
      setError("Could not add the candidate: " + err.message);
    }
  }

  // Removes a candidate (only possible while the poll has no votes for them).
  async function handleRemoveCandidate(candidateId) {
    setError("");
    try {
      await removeCandidate(candidateId);
      await selectPoll(selectedId);
    } catch (err) {
      console.error("Remove candidate failed:", err);
      setError("Could not remove the candidate: " + err.message);
    }
  }

  // Opens a draft poll so students can vote.
  async function handleOpen() {
    setError("");
    setMessage("");
    if (candidates.length < 2) return setError("Add at least 2 candidates before opening the poll.");
    try {
      await setPollStatus(selectedId, "open");
      setMessage("The poll is open.");
      setPolls(await listPolls());
    } catch (err) {
      console.error("Open poll failed:", err);
      setError("Could not open the poll: " + err.message);
    }
  }

  // Closes the poll, picks the winner and updates the cabinet.
  async function handleClose() {
    setError("");
    setMessage("");
    try {
      const winnerId = await closePoll(selectedId);
      setMessage(winnerId ? "Poll closed. The winner was added to the cabinet." : "Poll closed. It is a tie or there were no votes, so choose the winner below.");
      setPolls(await listPolls());
      await selectPoll(selectedId);
    } catch (err) {
      console.error("Close poll failed:", err);
      setError("Could not close the poll: " + err.message);
    }
  }

  // Warden picks the winner after a tie.
  async function handlePickWinner(candidateId) {
    setError("");
    setMessage("");
    try {
      await setWinner(selectedId, candidateId);
      setMessage("Winner saved and added to the cabinet.");
      setPolls(await listPolls());
    } catch (err) {
      console.error("Set winner failed:", err);
      setError("Could not save the winner: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  const poll = polls.find((p) => p.id === selectedId);
  const winner = poll && results.find((r) => r.candidate_id === poll.winner_candidate_id);

  return (
    <div className="page">
      <h1>Polls</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}

      <div className="card">
        <h3>New poll</h3>
        <form className="form-stack" onSubmit={handleCreate}>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
          <label>Cabinet position
            <select value={form.position_id} onChange={(e) => setForm({ ...form, position_id: e.target.value })} required>
              <option value="">Choose a position</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>Cabinet the winner joins
            <select value={form.cabinet_id} onChange={(e) => setForm({ ...form, cabinet_id: e.target.value })}>
              <option value="">None (do not add automatically)</option>
              {cabinets.map((c) => <option key={c.id} value={c.id}>{c.month_start.slice(0, 7)}</option>)}
            </select>
          </label>
          <button className="btn" type="submit">Create poll</button>
        </form>
      </div>

      <h2>All polls</h2>
      {polls.length === 0 && <p className="muted">No polls yet.</p>}
      {polls.map((p) => (
        <div className="card" key={p.id}>
          <div className="row" style={{ marginBottom: 0 }}>
            <div style={{ flex: 1 }}>
              <strong>{p.title}</strong>
              <div className="muted">{p.cabinet_positions?.name}, status: {p.status}</div>
            </div>
            <button className="btn secondary" onClick={() => selectPoll(p.id)}>Manage</button>
          </div>
        </div>
      ))}

      {poll && (
        <div className="card">
          <h3>{poll.title} ({poll.status})</h3>

          {poll.status === "draft" && (
            <div className="row">
              <label>Add candidate
                <select value={newCandidate} onChange={(e) => setNewCandidate(e.target.value)}>
                  <option value="">Choose a student</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.roll_no} - {s.users.full_name}</option>)}
                </select>
              </label>
              <button className="btn" onClick={handleAddCandidate}>Add</button>
            </div>
          )}

          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Candidate</th><th>Votes</th><th></th></tr></thead>
              <tbody>
                {candidates.length === 0 && <tr><td colSpan="3" className="muted">No candidates yet.</td></tr>}
                {candidates.map((c) => {
                  const r = results.find((x) => x.candidate_id === c.candidate_id);
                  return (
                    <tr key={c.candidate_id} className={c.candidate_id === poll.winner_candidate_id ? "highlight" : ""}>
                      <td>{c.student_name} ({c.roll_no})</td>
                      <td>{r ? r.votes : 0}</td>
                      <td>
                        {poll.status === "draft" && <button className="btn small" onClick={() => handleRemoveCandidate(c.candidate_id)}>Remove</button>}
                        {poll.status === "closed" && !poll.winner_candidate_id && (
                          <button className="btn small" onClick={() => handlePickWinner(c.candidate_id)}>Make winner</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {poll.status === "draft" && <button className="btn" onClick={handleOpen}>Open poll</button>}
          {poll.status === "open" && <button className="btn danger" onClick={handleClose}>Close poll and pick winner</button>}
          {poll.status === "closed" && winner && (
            <p className="winner">
              Winner: {winner.student_name}.{" "}
              {poll.cabinets?.month_start && (
                <Link to={"/warden/cabinet?month=" + poll.cabinets.month_start.slice(0, 7)}>Edit the cabinet</Link>
              )}
            </p>
          )}
          {poll.status === "closed" && !winner && <p className="muted">Tie or no votes. Choose the winner in the table.</p>}
        </div>
      )}
    </div>
  );
}
