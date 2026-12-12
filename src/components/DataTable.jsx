import { useState } from "react";

// Compares two cell values for sorting. Empty values always go last.
function compareValues(a, b, dir) {
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  let result;
  if (typeof a === "number" && typeof b === "number") result = a - b;
  else result = String(a).localeCompare(String(b), undefined, { numeric: true });
  return dir === "asc" ? result : -result;
}

// A table you can sort (click a heading) and search.
// columns: [{ key, label, render(row) }]   searchKeys: row fields to search in.
export default function DataTable({ columns, rows, searchKeys = [], onRowClick, emptyText = "No data." }) {
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [search, setSearch] = useState("");

  const term = search.trim().toLowerCase();
  let shown = rows.filter((row) => {
    if (!term) return true;
    return searchKeys.some((k) => String(row[k] ?? "").toLowerCase().includes(term));
  });
  if (sortKey) shown = [...shown].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir));

  // Sorts by a column; clicking the same column again flips the direction.
  function handleSort(key) {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  return (
    <div>
      {searchKeys.length > 0 && (
        <input
          className="search"
          placeholder="Search by name or roll no"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="sortable" onClick={() => handleSort(c.key)}>
                  {c.label}
                  {sortKey === c.key ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr><td colSpan={columns.length} className="muted">{emptyText}</td></tr>
            )}
            {shown.map((row, i) => (
              <tr key={row.id ?? row.student_id ?? i} className={onRowClick ? "clickable" : ""} onClick={() => onRowClick && onRowClick(row)}>
                {columns.map((c) => (
                  <td key={c.key}>{c.render ? c.render(row) : row[c.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
