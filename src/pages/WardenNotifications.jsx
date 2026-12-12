import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { listNotifications, createNotification } from "../api/notifications";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { fmtDateTime } from "../lib/format";

// Warden page: create events shown on the home page.
// (Presentations and tests create their own notification automatically.)
export default function WardenNotifications() {
  const { profile } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ type: "other", title: "", details: "", event_date: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads all notifications, newest event first.
  async function load() {
    try {
      const data = await listNotifications();
      setItems([...data].sort((a, b) => new Date(b.event_date || 0) - new Date(a.event_date || 0)));
    } catch (err) {
      console.error("Load notifications failed:", err);
      setError("Could not load events: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Saves a new event.
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await createNotification({
        created_by: profile.user_id,
        type: form.type,
        title: form.title,
        details: form.details || null,
        event_date: form.event_date ? new Date(form.event_date).toISOString() : null,
      });
      setForm({ type: "other", title: "", details: "", event_date: "" });
      setMessage("Event created.");
      await load();
    } catch (err) {
      console.error("Create event failed:", err);
      setError("Could not create the event: " + err.message);
    }
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>Events</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}

      <div className="card">
        <form className="form-stack" onSubmit={handleSubmit}>
          <label>Type
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="presentation">Presentation</option>
              <option value="hostel_test">Hostel test</option>
              <option value="college_test">College test</option>
              <option value="poll">Poll</option>
              <option value="cabinet">Cabinet</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
          <label>Details<textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></label>
          <label>Event date and time<input type="datetime-local" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} /></label>
          <button className="btn" type="submit">Create event</button>
        </form>
      </div>

      <h2>All events</h2>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Date</th><th>Type</th><th>Title</th></tr></thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan="3" className="muted">No events yet.</td></tr>}
            {items.map((n) => (
              <tr key={n.id}><td>{n.event_date ? fmtDateTime(n.event_date) : "No date"}</td><td>{n.type}</td><td>{n.title}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
