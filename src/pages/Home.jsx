import { useEffect, useState } from "react";
import { listNotifications } from "../api/notifications";
import { fmtDateTime } from "../lib/format";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

const typeLabels = {
  presentation: "Presentation",
  hostel_test: "Hostel test",
  college_test: "College test",
  poll: "Poll",
  cabinet: "Cabinet",
  other: "Event",
};

// Shows one event with its type, title, date and full details.
function EventCard({ item, past }) {
  return (
    <div className={"card event" + (past ? " past" : "")}>
      <div>
        <span className="tag">{typeLabels[item.type] || item.type}</span>
        <span className="muted">{item.event_date ? fmtDateTime(item.event_date) : "No date"}</span>
      </div>
      <h3>{item.title}</h3>
      {item.details && <p className="details">{item.details}</p>}
    </div>
  );
}

// Home page: upcoming events first, past events below.
export default function Home() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Loads the notifications once when the page opens.
  useEffect(() => {
    async function load() {
      try {
        setItems(await listNotifications());
      } catch (err) {
        console.error("Could not load notifications:", err);
        setError("Could not load events: " + err.message);
      }
      setLoading(false);
    }
    load();
  }, []);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const upcoming = items.filter((n) => !n.event_date || new Date(n.event_date) >= startOfToday);
  const past = items
    .filter((n) => n.event_date && new Date(n.event_date) < startOfToday)
    .sort((a, b) => new Date(b.event_date) - new Date(a.event_date));

  return (
    <div className="page">
      <section className="home-hero">
        <img className="home-logo" src="/assets/Meezan%20logo.jpg" alt="Meezan Hostel Karachi logo" />
        <div>
          <p className="eyebrow">Welcome to</p>
          <h1>Meezan Hostel Karachi</h1>
          <p className="muted">Stay connected with hostel events, activities, and academic updates.</p>
        </div>
      </section>
      <h1>Upcoming events</h1>
      <ErrorMessage message={error} />
      {loading && <Loading />}
      {!loading && !error && upcoming.length === 0 && <p className="muted">No upcoming events yet.</p>}
      {upcoming.map((n) => <EventCard key={n.id} item={n} />)}

      {past.length > 0 && (
        <>
          <h2>Past</h2>
          {past.map((n) => <EventCard key={n.id} item={n} past />)}
        </>
      )}
    </div>
  );
}
