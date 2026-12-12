import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  getCurrentYear, listPresentations, createPresentation, listActiveStudents,
  getPresentationMarks, savePresentationMarks,
} from "../api/performance";
import MarksEntry from "../components/MarksEntry";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import { fmtDate } from "../lib/format";

// Splits a CSV line while keeping commas inside quoted values.
function splitCsvLine(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("A CSV value has an unmatched quote.");
  cells.push(cell.trim());
  return cells;
}

// Reads a column such as 1st_15_Aug_2026 into a title and ISO date.
function parsePresentationHeader(header, fallbackYear) {
  const match = header.trim().match(/^(\d+(?:st|nd|rd|th))[-_\s]+(\d{1,2})(?:st|nd|rd|th)?[-_\s]+(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sept|Sep|Seapt|October|Oct|November|Nov|December|Dec)[-_\s]*(\d{4})?$/i);
  if (!match) return null;
  const months = {
    january: 0, jan: 0, february: 1, feb: 1, march: 2, mar: 2, april: 3, apr: 3,
    may: 4, june: 5, jun: 5, july: 6, jul: 6, august: 7, aug: 7,
    september: 8, sept: 8, sep: 8, seapt: 8, october: 9, oct: 9,
    november: 10, nov: 10, december: 11, dec: 11,
  };
  const month = months[match[3].toLowerCase()];
  const year = Number(match[4] || fallbackYear);
  const date = new Date(year, month, Number(match[2]));
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== Number(match[2])) {
    throw new Error(`Invalid presentation date in column "${header}".`);
  }
  const heldOn = `${year}-${String(month + 1).padStart(2, "0")}-${String(Number(match[2])).padStart(2, "0")}`;
  return { title: `${match[1]} - ${match[2]} ${match[3]} ${year}`, held_on: heldOn };
}

// Warden page: create a presentation, then enter marks for all students.
export default function WardenPresentations() {
  const { profile } = useAuth();
  const [year, setYear] = useState(null);
  const [list, setList] = useState([]);
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState(null);   // the presentation whose marks are shown
  const [initial, setInitial] = useState({});
  const [presentationGroups, setPresentationGroups] = useState({});
  const [form, setForm] = useState({ title: "", content: "", held_on: "", total_marks: "" });
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Loads the current year, its presentations and the student list.
  async function load() {
    try {
      const y = await getCurrentYear();
      setYear(y);
      if (y) setList(await listPresentations(y.id));
      setStudents(await listActiveStudents());
    } catch (err) {
      console.error("Load failed:", err);
      setError("Could not load data: " + err.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // Creates the presentation (and its notification).
  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!year) return setError("There is no current academic year. Ask the admin to create one.");
    if (!profile.warden_id) return setError("Your account has no warden profile.");
    if (Number(form.total_marks) <= 0) return setError("Total marks must be more than 0.");
    try {
      const created = await createPresentation(
        { academic_year_id: year.id, title: form.title, content: form.content, held_on: form.held_on, total_marks: Number(form.total_marks) },
        profile.warden_id,
        profile.user_id
      );
      setForm({ title: "", content: "", held_on: "", total_marks: "" });
      setMessage("Presentation created and added to the events.");
      setList(await listPresentations(year.id));
      await openMarks(created);
    } catch (err) {
      console.error("Create presentation failed:", err);
      setError("Could not create the presentation: " + err.message);
    }
  }

  // Opens the marks table of one presentation with the marks already saved.
  async function openMarks(presentation) {
    setError("");
    try {
      const rows = await getPresentationMarks(presentation.id);
      const map = {};
      const groups = {};
      rows.forEach((r) => {
        map[r.student_id] = r.marks;
        groups[r.student_id] = r.presentation_group;
      });
      setInitial(map);
      setPresentationGroups(groups);
      setSelected(presentation);
    } catch (err) {
      console.error("Load marks failed:", err);
      setError("Could not load marks: " + err.message);
    }
  }

  // Imports dated presentation columns, creates presentations, and saves all marks.
  async function handleCsvImport(event) {
      const file = event.target.files[0];
      event.target.value = "";
      setError("");
      setMessage("");
      if (!file) return;
      if (!year) return setError("There is no current academic year.");
      if (!profile.warden_id) return setError("Your account has no warden profile.");

      setImporting(true);
      try {
        const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
        if (lines.length < 2) throw new Error("The CSV must contain a header and at least one student row.");
        const headers = splitCsvLine(lines[0]);
        const normalized = headers.map((header) => header.toLowerCase().replace(/\s+/g, "_"));
        const yearHeader = headers.find((header) => /(?:^|[-_])\d{4}$/.test(header.trim()));
        const fallbackYear = yearHeader ? Number(yearHeader.trim().match(/\d{4}$/)[0]) : new Date().getFullYear();
        const studentIndex = normalized.findIndex((header) => ["student_id", "studentid", "erp"].includes(header));
        const groupIndex = normalized.findIndex((header) => ["presentation_group", "group", "presentationgroup"].includes(header));
        if (studentIndex === -1) throw new Error("The CSV must contain a Student ID or student_id column.");
        const presentationColumns = headers
          .map((header, index) => ({ header, index, info: parsePresentationHeader(header, fallbackYear) }))
          .filter((column) => column.info);
        if (presentationColumns.length === 0) throw new Error("No dated presentation columns were found.");

        const studentsByRoll = new Map(students.map((student) => [String(student.roll_no).trim(), student]));
        const parsedRows = lines.slice(1).map((line) => splitCsvLine(line));
        const importedPresentations = [];
        const existingPresentations = [...list];
        for (const column of presentationColumns) {
          const marks = [];
          for (let rowIndex = 0; rowIndex < parsedRows.length; rowIndex += 1) {
            const row = parsedRows[rowIndex];
            const rollNo = row[studentIndex] || "";
            if (!rollNo) continue;
            const student = studentsByRoll.get(rollNo);
            if (!student) throw new Error(`Row ${rowIndex + 2}: student ID ${rollNo} is not an active student.`);
            const marksText = (row[column.index] || "").replace("%", "").trim();
            if (!marksText) continue;
            const marksValue = Number(marksText);
            if (!Number.isFinite(marksValue) || marksValue < 0 || marksValue > 100) {
              throw new Error(`Column "${column.header}", student ${rollNo}: percentage must be between 0 and 100.`);
            }
            marks.push({
              student_id: student.id,
              marks: marksValue,
              presentation_group: groupIndex >= 0 ? row[groupIndex] || null : null,
            });
          }
          let presentation = existingPresentations.find(
            (item) => item.title === column.info.title && item.held_on === column.info.held_on
          );
          if (!presentation) {
            presentation = await createPresentation(
              { academic_year_id: year.id, title: column.info.title, held_on: column.info.held_on, total_marks: 100 },
              profile.warden_id,
              profile.user_id
            );
            existingPresentations.push(presentation);
          }
          if (marks.length > 0) await savePresentationMarks(presentation.id, marks);
          importedPresentations.push(column.info.title);
        }
        setList(await listPresentations(year.id));
        setMessage(`Imported ${importedPresentations.length} presentation(s) from ${file.name}.`);
      } catch (err) {
        console.error("Importing presentations CSV failed:", err);
        setError("Could not import presentations: " + err.message);
      }
      setImporting(false);
  }

  if (loading) return <div className="page"><Loading /></div>;

  return (
    <div className="page">
      <h1>Presentations</h1>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      {!year && <div className="notice error">There is no current academic year. Ask the admin to create one.</div>}

      <div className="card">
        <h3>New presentation</h3>
        <form className="form-stack" onSubmit={handleCreate}>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
          <label>Details shown to students
            <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          </label>
          <div className="row">
            <label>Date<input type="date" value={form.held_on} onChange={(e) => setForm({ ...form, held_on: e.target.value })} required /></label>
            <label>Total marks<input type="number" step="0.01" min="0.01" value={form.total_marks} onChange={(e) => setForm({ ...form, total_marks: e.target.value })} required /></label>
          </div>

          <div className="card">
            <h3>Import presentations CSV</h3>
            <p className="muted">Required columns: Student ID, Student Name, Presentation Group, then dated columns such as <code>1st_15_Aug_2026</code>. Values are percentages out of 100.</p>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvImport} disabled={importing} />
            {importing && <Loading />}
          </div>
          <button className="btn" type="submit">Create presentation</button>
        </form>
      </div>

      <h2>This year's presentations</h2>
      {list.length === 0 && <p className="muted">No presentations yet.</p>}
      {list.map((p) => (
        <div key={p.id} className="card">
          <div className="row" style={{ marginBottom: 0 }}>
            <div style={{ flex: 1 }}>
              <strong>{p.title}</strong>
              <div className="muted">{fmtDate(p.held_on)}, out of {p.total_marks}</div>
            </div>
            <button className="btn secondary" onClick={() => openMarks(p)}>Enter marks</button>
          </div>
        </div>
      ))}

      {selected && (
        <div className="card">
          <h3>Marks: {selected.title}</h3>
          <MarksEntry
            key={selected.id}
            students={students}
            initial={initial}
            totalMarks={selected.total_marks}
            showPresentationGroup
            initialGroups={presentationGroups}
            onSave={(rows) => savePresentationMarks(selected.id, rows)}
          />
        </div>
      )}
    </div>
  );
}
