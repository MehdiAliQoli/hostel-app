import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { listPolls, getCandidates, getResults, castVote, getMyVotedPollIds } from "../api/polls";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

// Student page: vote in open polls (one vote each) and see results of closed polls.
export default function Polls() {
  const { profile } = useAuth();
  const [polls, setPolls] = useState([]);
  const [candidates, setCandidates] = useState({});   // pollId -> candidates (open polls)
  const [results, setResults] = useState({});         // pollId -> results (closed polls)
  const [votedIds, setVotedIds] = useState([]);
  const [choice, setChoice] = useState({});           // pollId -> chosen candidateId
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads polls, my voted polls, and candidates or results for each poll.
  async function load() {
    try {
      const list = await listPolls();
      setPolls(list);
      setVotedIds(await getMyVotedPollIds(profile.student_id));
      const cand = {};
      const res = {};
      for (const p of list) {
        if (p.status === "open") cand[p.id] = await getCandidates(p.id);
        if (p.status === "closed") res[p.id] = await getResults(p.id);
      }
      setCandidates(cand);
      setResults(res);
    } catch (err) {
      console.error("Load polls failed:", err);
      setError("Could not load polls: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Sends the vote for one poll.
  async function handleVote(pollId) {
    setError("");
    setMessage("");
    if (!choice[pollId]) return setError("Choose a candidate first.");
    setBusyId(pollId);
    try {
      await castVote(pollId, Number(choice[pollId]), profile.student_id);
      setMessage("Your vote was saved. Votes are secret.");
      setVotedIds([...votedIds, pollId]);
    } catch (err) {
      console.error("Vote failed:", err);
      if (String(err.message).includes("duplicate key")) {
        setError("You have already voted in this poll.");
        setVotedIds([...votedIds, pollId]);
      } else {
        setError("Could not save your vote: " + err.message);
      }
    }
    setBusyId(null);
  }

  if (loading) return <div className="page"><Loading /></div>;

  const openPolls = polls.filter((p) => p.status === "open");
  const closedPolls = polls.filter((p) => p.status === "closed");

  return (
    <div className="page">
      <h1>Polls</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}

      <h2>Open polls</h2>
      {openPolls.length === 0 && <p className="muted">There are no open polls right now.</p>}
      {openPolls.map((p) => (
        <div className="card" key={p.id}>
          <h3>{p.title}</h3>
          <p className="muted">Position: {p.cabinet_positions?.name}</p>
          {votedIds.includes(p.id) ? (
            <p className="winner">You have voted. Results appear after the poll closes.</p>
          ) : (
            <>
              {(candidates[p.id] || []).map((c) => (
                <label key={c.candidate_id} style={{ flexDirection: "row", alignItems: "center", fontWeight: 400, marginBottom: "0.3rem" }}>
                  <input
                    type="radio" name={"poll" + p.id} value={c.candidate_id}
                    checked={String(choice[p.id]) === String(c.candidate_id)}
                    onChange={() => setChoice({ ...choice, [p.id]: c.candidate_id })}
                  />
                  {c.student_name} ({c.roll_no})
                </label>
              ))}
              {(candidates[p.id] || []).length === 0 && <p className="muted">No candidates yet.</p>}
              <button className="btn" onClick={() => handleVote(p.id)} disabled={busyId === p.id}>
                {busyId === p.id ? "Saving..." : "Vote"}
              </button>
            </>
          )}
        </div>
      ))}

      <h2>Closed polls</h2>
      {closedPolls.length === 0 && <p className="muted">No closed polls yet.</p>}
      {closedPolls.map((p) => (
        <div className="card" key={p.id}>
          <h3>{p.title}</h3>
          <p className="muted">Position: {p.cabinet_positions?.name}</p>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Candidate</th><th>Votes</th></tr></thead>
              <tbody>
                {(results[p.id] || []).map((r) => (
                  <tr key={r.candidate_id} className={r.candidate_id === p.winner_candidate_id ? "highlight" : ""}>
                    <td>{r.student_name} ({r.roll_no}){r.candidate_id === p.winner_candidate_id ? " (winner)" : ""}</td>
                    <td>{r.votes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!p.winner_candidate_id && <p className="muted">No winner has been chosen yet.</p>}
        </div>
      ))}
    </div>
  );
}
