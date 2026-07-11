export function formatPercent(value, { signed = false } = {}) {
  const percent = Math.round(value * 100);
  const sign = signed && percent >= 0 ? "+" : "";
  return `${sign}${percent}%`;
}
