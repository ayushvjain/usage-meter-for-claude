'use strict';

/* The first-run guide. It follows whatever style and theme are set, so what it describes
   looks like what the reader will actually see. */

(() => {
  chrome.runtime.sendMessage({ type: 'get' }).then((payload) => {
    const settings = payload && payload.settings;
    if (!settings) return;
    const root = document.documentElement;
    if (settings.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    root.dataset.style = settings.style;
    root.dataset.accent = settings.accent;
  }).catch(() => {});

  document.getElementById('done').addEventListener('click', () => window.close());
  document.getElementById('settings').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'openOptions' }).catch(() => {});
  });
})();
