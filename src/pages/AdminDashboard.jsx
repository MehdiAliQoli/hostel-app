import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from "recharts";
import { getAcademicYears, getAllStudentsPerformance, getAcademicTrends } from "../api/performance";
import DataTable from "../components/DataTable";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { pct, num, fmtDate } from "../lib/format";

// Average of the numbers in a list that are not null (null if none).
function average(values) {
  const real = values.filter((v) => v !== null && v !== undefined);
  if (real.length === 0) return null;
  return real.reduce((a, b) => a + b, 0) / real.length;
}

// Keeps the latest row for a student when an identical presentation was imported twice.
function uniqueRows(rows, keyOf) {
  const map = new Map();
  rows.forEach((row) => map.set(keyOf(row), row));
  return [...map.values()];
}

// Groups percentage rows by a chart label and calculates their average.
function averageBy(rows, labelOf, percentOf) {
  const groups = new Map();
  rows.forEach((row) => {
    const label = labelOf(row);
    const percent = percentOf(row);
    if (percent === null || percent === undefined) return;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(percent);
  });
  return [...groups.entries()].map(([label, values]) => ({
    label,
    average: Number(average(values).toFixed(1)),
  }));
}

// Escapes one value for a CSV cell.
function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}

// Warden/admin dashboard: results of all students, with filters, sorting, top/bottom 5 and CSV export.
export default function AdminDashboard() {
  const navigate = useNavigate();
  const [years, setYears] = useState([]);
  const [yearId, setYearId] = useState("");
  const [batch, setBatch] = useState("");
  const [rows, setRows] = useState([]);
  const [trends, setTrends] = useState(null);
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

  // Loads all students' results when the year changes.
  useEffect(() => {
    if (!yearId) return;
    async function loadRows() {
      setLoading(true);
      setError("");
      try {
        const [performanceRows, trendRows] = await Promise.all([
          getAllStudentsPerformance(Number(yearId)),
          getAcademicTrends(Number(yearId)),
        ]);
        setRows(performanceRows);
        setTrends(trendRows);
      } catch (err) {
        console.error("Load dashboard failed:", err);
        setError("Could not load results: " + err.message);
      }
      setLoading(false);
    }
    loadRows();
  }, [yearId]);

  const batches = [...new Set(rows.map((r) => r.batch).filter(Boolean))].sort();
  const filtered = batch ? rows.filter((r) => r.batch === batch) : rows;
  const ranked = filtered.filter((r) => r.overall_pct !== null).sort((a, b) => b.overall_pct - a.overall_pct);
  const top5 = ranked.slice(0, 5);
  const bottom5 = ranked.length > 5 ? ranked.slice(-5).reverse() : [];
  const chartData = [
    { name: "Presentations", average: average(filtered.map((r) => r.presentation_pct)) },
    { name: "Hostel tests", average: average(filtered.map((r) => r.hostel_pct)) },
    { name: "College tests", average: average(filtered.map((r) => r.college_pct)) },
  ].map((d) => ({ ...d, average: d.average === null ? 0 : Number(d.average.toFixed(1)) }));
  const trendPresentations = trends ? trends.presentations.filter((r) => !batch || (r.students && r.students.batch === batch)) : [];
  const trendTests = trends ? [...trends.hostel, ...trends.college].filter((r) => !batch || (r.students && r.students.batch === batch)) : [];
  const presentationRows = trends ? uniqueRows(
    trendPresentations,
    (r) => `${r.presentations.title}|${r.presentations.held_on}|${r.student_id}`
  ) : [];
  const testRows = trendTests;
  const trendChartData = [
    ...averageBy(
      presentationRows,
      (r) => r.presentations.held_on,
      (r) => (Number(r.marks) / Number(r.presentations.total_marks)) * 100
    ).map((r) => ({ date: r.label, presentations: r.average })),
    ...averageBy(
      testRows,
      (r) => r.hostel_tests ? r.hostel_tests.held_on : r.college_tests.held_on,
      (r) => {
        const test = r.hostel_tests || r.college_tests;
        return (Number(r.marks) / Number(test.total_marks)) * 100;
      }
    ).map((r) => ({ date: r.label, tests: r.average })),
  ].reduce((result, item) => {
    const current = result.find((row) => row.date === item.date);
    if (current) Object.assign(current, item);
    else result.push(item);
    return result;
  }, []).sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ ...r, date: fmtDate(r.date) }));
  const subjectChartData = averageBy(
    testRows,
    (r) => (r.subjects && r.subjects.name) || "Unknown",
    (r) => {
      const test = r.hostel_tests || r.college_tests;
      return (Number(r.marks) / Number(test.total_marks)) * 100;
    }
  );

  // Downloads the rows (for the selected year and batch) as a CSV file.
  function handleExport() {
    const header = ["Roll no", "Name", "Batch", "Presentation %", "Hostel test %", "College test %", "Discipline total", "Overall %"];
    const lines = [header.map(csvCell).join(",")];
    filtered.forEach((r) => {
      lines.push([r.roll_no, r.full_name, r.batch, r.presentation_pct, r.hostel_pct, r.college_pct, r.discipline_total, r.overall_pct].map(csvCell).join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "meezan-hostel-results.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const columns = [
    { key: "roll_no", label: "Roll no" },
    { key: "full_name", label: "Name" },
    { key: "presentation_pct", label: "Presentation %", render: (r) => pct(r.presentation_pct) },
    { key: "hostel_pct", label: "Hostel test %", render: (r) => pct(r.hostel_pct) },
    { key: "college_pct", label: "College test %", render: (r) => pct(r.college_pct) },
    { key: "discipline_total", label: "Discipline total", render: (r) => num(r.discipline_total) },
    { key: "overall_pct", label: "Overall %", render: (r) => pct(r.overall_pct) },
  ];

  // Small table for the top 5 / bottom 5 lists.
  function RankList({ title, list }) {
    return (
      <div className="card">
        <h3>{title}</h3>
        {list.length === 0 && <p className="muted">Not enough data yet.</p>}
        <ol>
          {list.map((r) => (
            <li key={r.student_id}>{r.full_name} ({r.roll_no}): {pct(r.overall_pct)}</li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Student results</h1>
      <div className="row">
        <label>Academic year
          <select value={yearId} onChange={(e) => setYearId(e.target.value)}>
            {years.map((y) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? " (current)" : ""}</option>)}
          </select>
        </label>
        <label>Batch
          <select value={batch} onChange={(e) => setBatch(e.target.value)}>
            <option value="">All batches</option>
            {batches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <button className="btn secondary" onClick={handleExport} disabled={filtered.length === 0}>Export to CSV</button>
      </div>
      <ErrorMessage message={error} />
      {!loading && years.length === 0 && <div className="notice error">No academic year exists yet. The admin can create one under Years.</div>}
      {loading && <Loading />}

      {!loading && !error && years.length > 0 && (
        <>
          <div className="two-col">
            <RankList title="Top 5 by overall %" list={top5} />
            <RankList title="Bottom 5 by overall %" list={bottom5} />
          </div>

          <div className="card">
            <h3>Average % per category</h3>
            <div style={{ width: "100%", height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Bar dataKey="average" fill="#0e4a45" name="Average %" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <h3>Academic trend</h3>
            {trendChartData.length === 0 && <p className="muted">No dated presentation or test results yet.</p>}
            {trendChartData.length > 0 && (
              <div style={{ width: "100%", height: 280 }}>
                <ResponsiveContainer>
                  <LineChart data={trendChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="presentations" stroke="#b07d1f" name="Presentations %" connectNulls />
                    <Line type="monotone" dataKey="tests" stroke="#0e4a45" name="Tests %" connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card">
            <h3>Average by test subject</h3>
            {subjectChartData.length === 0 && <p className="muted">No subject test results yet.</p>}
            {subjectChartData.length > 0 && (
              <div style={{ width: "100%", height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={subjectChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip />
                    <Bar dataKey="average" fill="#0e4a45" name="Average %" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <h2>All students</h2>
          <p className="muted">Click a heading to sort. Click a row to open the student's details. N/A means no data (not zero).</p>
          <DataTable
            columns={columns}
            rows={filtered}
            searchKeys={["full_name", "roll_no"]}
            onRowClick={(r) => navigate("/students/" + r.student_id)}
            emptyText="No students found."
          />
        </>
      )}
    </div>
  );
}
