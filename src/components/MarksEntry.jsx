import { useState } from "react";
import ErrorMessage from "./ErrorMessage";

// Table to type marks for every student, then save them all at once.
// students: [{ id, roll_no, users: { full_name } }]
// initial: { [studentId]: marks } (marks already saved)
// onSave(rows): rows = [{ student_id, marks }]. Use key={...} on this component to reset it.
export default function MarksEntry({ students, initial, totalMarks, onSave, showStudentDetails = false, csvIdColumn = "roll_no", showPresentationGroup = false, initialGroups = {} }) {
  const start = {};
  students.forEach((s) => {
    start[s.id] = initial[s.id] !== undefined ? String(initial[s.id]) : "";
  });
  const [values, setValues] = useState(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function parseCsvLine(line) {
    const cells = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = !quoted;
        }
      } else if (char === "," && !quoted) {
        cells.push(cell.trim());
        cell = "";
      } else {
        cell += char;
      }
    }
    if (quoted) throw new Error("A CSV value has an unmatched quote.");
    cells.push(cell.trim());
    return cells;
  }

  async function handleCsvImport(event) {
    const file = event.target.files[0];
    event.target.value = "";
    setError("");
    setMessage("");
    if (!file) return;

    try {
      const text = (await file.text()).replace(/^\uFEFF/, "");
      const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
      if (lines.length < 2) throw new Error("The CSV must contain a header and at least one student row.");

      const header = parseCsvLine(lines[0]).map((cell) => cell.toLowerCase());
      const rollIndex = header.indexOf(csvIdColumn);
      const marksIndex = header.indexOf("marks");
      if (rollIndex === -1 || marksIndex === -1) {
        throw new Error(`The CSV header must contain ${csvIdColumn} and marks.`);
      }

      const byRollNo = new Map(students.map((student) => [String(student.roll_no).trim(), student]));
      const imported = {};
      const seen = new Set();
      for (let i = 1; i < lines.length; i += 1) {
        const row = parseCsvLine(lines[i]);
        const rollNo = row[rollIndex] || "";
        const marksText = row[marksIndex] || "";
        if (!rollNo && !marksText) continue;
        if (!rollNo) throw new Error(`Row ${i + 1}: ${csvIdColumn} is required.`);
        if (!marksText) throw new Error(`Row ${i + 1}: marks is required for ${rollNo}.`);
        if (seen.has(rollNo)) throw new Error(`Row ${i + 1}: duplicate ${csvIdColumn} ${rollNo}.`);

        const student = byRollNo.get(rollNo);
        if (!student) throw new Error(`Row ${i + 1}: student ${rollNo} is not an active student.`);
        const marks = Number(marksText);
        if (!Number.isFinite(marks) || marks < 0 || marks > Number(totalMarks)) {
          throw new Error(`Row ${i + 1}: marks for ${student.users.full_name} (${rollNo}) must be between 0 and ${totalMarks}.`);
        }
        seen.add(rollNo);
        imported[student.id] = String(marks);
      }
      if (seen.size === 0) throw new Error("The CSV does not contain any marks.");

      setValues({ ...values, ...imported });
      setMessage(`Loaded ${seen.size} marks from ${file.name}. Review them, then click Save all marks.`);
    } catch (err) {
      console.error("Importing marks CSV failed:", err);
      setError("Could not import CSV: " + err.message);
    }
  }

  // Checks every mark (0 to total marks), then calls onSave with the filled rows.
  async function handleSave() {
    setError("");
    setMessage("");
    const rows = [];
    for (const s of students) {
      const text = values[s.id];
      if (text === "" || text === undefined) continue; // left blank = no mark
      const marks = Number(text);
      if (Number.isNaN(marks) || marks < 0 || marks > Number(totalMarks)) {
        setError(`Marks for ${s.users.full_name} (${s.roll_no}) must be between 0 and ${totalMarks}.`);
        return;
      }
      rows.push({
        student_id: s.id,
        marks,
        presentation_group: showPresentationGroup ? initialGroups[s.id] || null : undefined,
      });
    }
    if (rows.length === 0) {
      setError("Enter at least one mark.");
      return;
    }
    setSaving(true);
    try {
      await onSave(rows);
      setMessage(`Saved ${rows.length} marks.`);
    } catch (err) {
      console.error("Saving marks failed:", err);
      setError("Could not save marks: " + err.message);
    }
    setSaving(false);
  }

  return (
    <div>
      <p className="muted">Total marks: {totalMarks}. Leave a box empty if the student has no mark.</p>
      <div className="row">
        <label>
          Import CSV
          <input type="file" accept=".csv,text/csv" onChange={handleCsvImport} disabled={saving} />
        </label>
        <span className="muted">Required columns: <code>{csvIdColumn},marks</code></span>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Roll no</th><th>Name</th>{showStudentDetails && <><th>Group</th><th>Year</th></>}{showPresentationGroup && <th>Presentation group</th>}<th>Marks</th></tr></thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.roll_no}</td>
                <td>{s.users.full_name}</td>
                {showStudentDetails && <><td>{s.study_groups ? s.study_groups.name : "N/A"}</td><td>{s.year_level}</td></>}
                {showPresentationGroup && <td>{initialGroups[s.id] || "N/A"}</td>}
                <td>
                  <input
                    type="number" step="0.01" min="0" max={totalMarks} className="marks-input"
                    value={values[s.id]}
                    onChange={(e) => setValues({ ...values, [s.id]: e.target.value })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ErrorMessage message={error} />
      {message && <div className="notice ok">{message}</div>}
      <button className="btn" onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save all marks"}</button>
    </div>
  );
}
