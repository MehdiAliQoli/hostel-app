import { useEffect, useState } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from "recharts";
import { getAcademicYears, getStudentSummary, getStudentItems } from "../api/performance";
import Loading from "./Loading";
import ErrorMessage from "./ErrorMessage";
import { pct, num, fmtDate } from "../lib/format";

// Percentage of one item, or null if the total is 0.
function itemPct(marks, total) {
  if (!total) return null;
  return (Number(marks) / Number(total)) * 100;
}

// Table of items that have marks AND total marks (presentations, tests).
function ItemsTable({ title, rows, getTitle, getInfo, getExtra }) {
  return (
    <div>
      <h3>{title}</h3>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Title</th>{getExtra && <th>Group</th>}<th>Date</th><th>Marks</th><th>Total marks</th><th>Percentage</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={getExtra ? "6" : "5"} className="muted">No marks yet.</td></tr>}
            {rows.map((r) => {
              const info = getInfo(r);
              return (
                <tr key={r.id}>
                  <td>{getTitle(r)}</td>
                  {getExtra && <td>{getExtra(r)}</td>}
                  <td>{fmtDate(info.held_on)}</td>
                  <td>{num(r.marks)}</td>
                  <td>{num(info.total_marks)}</td>
                  <td>{pct(itemPct(r.marks, info.total_marks))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Shows one student's performance for one academic year.
// Used by the student page (own data) and the admin/warden student page.
export default function PerformanceView({ studentId }) {
  const [years, setYears] = useState([]);
  const [yearId, setYearId] = useState("");
  const [summary, setSummary] = useState([]);
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Loads the academic years once and picks the current one.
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

  // Loads the numbers whenever the year or student changes.
  useEffect(() => {
    if (!yearId) return;
    async function loadData() {
      setLoading(true);
      setError("");
      try {
        setSummary(await getStudentSummary(studentId, Number(yearId)));
        setItems(await getStudentItems(studentId, Number(yearId)));
      } catch (err) {
        console.error("Load performance failed:", err);
        setError("Could not load performance: " + err.message);
      }
      setLoading(false);
    }
    loadData();
  }, [yearId, studentId]);

  if (years.length === 0 && !loading && !error) {
    return <p className="muted">No academic year has been created yet.</p>;
  }

  // Finds the summary row of one category.
  const row = (name) => summary.find((s) => s.category === name) || {};
  const categories = [
    ["presentation", "Presentations"],
    ["hostel_test", "Hostel tests"],
    ["college_test", "College tests"],
  ];
  const percents = categories.map(([key]) => row(key).percentage).filter((v) => v !== null && v !== undefined);
  const overall = percents.length ? percents.reduce((a, b) => a + b, 0) / percents.length : null;
  const discipline = row("discipline");
  const presentationTrend = [];
  const seenPresentations = new Set();
  items?.presentations.forEach((item) => {
    const key = `${item.presentations.title}|${item.presentations.held_on}`;
    if (seenPresentations.has(key)) return;
    seenPresentations.add(key);
    presentationTrend.push({
      date: item.presentations.held_on,
      presentation: itemPct(item.marks, item.presentations.total_marks),
    });
  });
  const testItems = items ? [...items.hostelTests, ...items.collegeTests] : [];
  testItems.forEach((item) => {
    const test = item.hostel_tests || item.college_tests;
    presentationTrend.push({
      date: test.held_on,
      tests: itemPct(item.marks, test.total_marks),
    });
  });
  presentationTrend.sort((a, b) => a.date.localeCompare(b.date));
  const subjectValues = {};
  testItems.forEach((item) => {
    const subject = item.subjects ? item.subjects.name : "Unknown";
    if (!subjectValues[subject]) subjectValues[subject] = [];
    subjectValues[subject].push(itemPct(item.marks, (item.hostel_tests || item.college_tests).total_marks));
  });
  const subjectTrend = Object.entries(subjectValues).map(([subject, values]) => ({
    subject,
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
  }));

  return (
    <div>
      <label style={{ maxWidth: 240, marginBottom: "1rem" }}>
        Academic year
        <select value={yearId} onChange={(e) => setYearId(e.target.value)}>
          {years.map((y) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? " (current)" : ""}</option>)}
        </select>
      </label>
      <ErrorMessage message={error} />
      {loading && <Loading />}

      {!loading && !error && items && (
        <>
          <div className="cards">
            <div className="stat overall">
              <div className="muted">Overall average</div>
              <div className="value">{pct(overall)}</div>
              <div className="muted">Presentations, hostel and college tests</div>
            </div>
            {categories.map(([key, label]) => (
              <div className="stat" key={key}>
                <div className="muted">{label}</div>
                <div className="value">{pct(row(key).percentage)}</div>
                <div className="muted">{row(key).item_count || 0} item(s)</div>
              </div>
            ))}
            <div className="stat">
              <div className="muted">Discipline</div>
              <div className="value">{discipline.item_count ? num(discipline.obtained) : "N/A"}</div>
              <div className="muted">Total marks, {discipline.item_count || 0} entr{discipline.item_count === 1 ? "y" : "ies"}</div>
            </div>
          </div>

          <div className="two-col">
            <div className="card">
              <h3>Performance trend</h3>
              {presentationTrend.length === 0 && testItems.length === 0 && <p className="muted">No dated results yet.</p>}
              {(presentationTrend.length > 0 || testItems.length > 0) && (
                <div style={{ width: "100%", height: 240 }}>
                  <ResponsiveContainer>
                    <LineChart data={presentationTrend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Legend />
                        <Line type="monotone" dataKey="presentation" stroke="#b07d1f" name="Presentation %" connectNulls />
                        <Line type="monotone" dataKey="tests" stroke="#0e4a45" name="Tests %" connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="card">
              <h3>Average by subject</h3>
              {subjectTrend.length === 0 && <p className="muted">No subject test results yet.</p>}
              {subjectTrend.length > 0 && (
                <div style={{ width: "100%", height: 240 }}>
                  <ResponsiveContainer>
                    <BarChart data={subjectTrend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="subject" />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Bar dataKey="average" fill="#0e4a45" name="Average %" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <ItemsTable title="Presentations" rows={items.presentations} getTitle={(r) => r.presentations.title} getInfo={(r) => r.presentations} getExtra={(r) => r.presentation_group || "N/A"} />
          <ItemsTable
            title="Hostel tests" rows={items.hostelTests}
            getTitle={(r) => r.hostel_tests.title + (r.subjects ? " (" + r.subjects.name + ")" : "")}
            getInfo={(r) => r.hostel_tests}
          />
          <ItemsTable
            title="College tests" rows={items.collegeTests}
            getTitle={(r) => r.college_tests.title + (r.subjects ? " (" + r.subjects.name + ")" : "")}
            getInfo={(r) => r.college_tests}
          />

          <h3>Discipline</h3>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Date</th><th>Marks</th><th>Reason</th></tr></thead>
              <tbody>
                {items.discipline.length === 0 && <tr><td colSpan="3" className="muted">No discipline marks yet.</td></tr>}
                {items.discipline.map((d) => (
                  <tr key={d.id}><td>{fmtDate(d.given_on)}</td><td>{num(d.marks)}</td><td className="pre">{d.reason}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
