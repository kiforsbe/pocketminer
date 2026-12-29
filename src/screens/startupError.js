export function showStartupError(error) {
  const panel = document.getElementById("startup-error");
  const detail = document.getElementById("startup-error-detail");
  if (detail) {
    detail.textContent = error?.message ?? String(error);
  }
  if (panel) {
    panel.hidden = false;
  }
}
