/* global document, localStorage */
try {
  const preference = localStorage.getItem('dcs-theme');
  document.documentElement.dataset.theme =
    preference === 'dark' || preference === 'light' ? preference : 'auto';
} catch {
  document.documentElement.dataset.theme = 'auto';
}
