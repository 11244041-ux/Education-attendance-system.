'use strict';
// Portal-aligned screen preferences. Runs before first paint (no defer) so the
// chosen theme applies without a flash. Order: ?theme= from the Portal launch
// URL, then this module's saved choice, then the device setting ("system").
(function () {
  const THEMES = ['light', 'dark', 'system'];
  const KEY = 'tcms-education-theme';
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const fromUrl = new URLSearchParams(window.location.search).get('theme');
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  let choice = THEMES.includes(fromUrl) ? fromUrl : THEMES.includes(saved) ? saved : 'system';
  function apply() {
    const dark = choice === 'dark' || (choice === 'system' && !!media?.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.themeChoice = choice;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#071725' : '#f2f6fa');
    for (const button of document.querySelectorAll('[data-theme-option]')) button.setAttribute('aria-pressed', String(button.dataset.themeOption === choice));
  }
  function setTheme(next) {
    if (!THEMES.includes(next)) return;
    choice = next;
    try { localStorage.setItem(KEY, next); } catch (_) {}
    apply();
  }
  media?.addEventListener?.('change', () => { if (choice === 'system') apply(); });
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-theme-option]');
    if (button) setTheme(button.dataset.themeOption);
  });
  document.addEventListener('DOMContentLoaded', apply);
  window.tcmsPreferences = { setTheme, get theme() { return choice; } };
  apply();
}());
