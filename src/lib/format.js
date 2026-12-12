// Shows a percentage like "82.5%", or "N/A" when there is no data.
export function pct(value) {
  if (value === null || value === undefined) return "N/A";
  return Number(value).toFixed(1) + "%";
}

// Shows a number with up to 2 decimals, or "N/A" when there is no data.
export function num(value) {
  if (value === null || value === undefined) return "N/A";
  return String(Number(Number(value).toFixed(2)));
}

// Shows a date like "14 Nov 2026".
export function fmtDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Shows a date and time like "14 Nov 2026, 09:00".
export function fmtDateTime(value) {
  if (!value) return "";
  return fmtDate(value) + ", " + new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

// Returns the current month as "YYYY-MM" (used by <input type="month">).
export function thisMonth() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
