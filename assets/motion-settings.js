// Apply the saved motion choice before styles render, then wire the settings dialog when available.
(() => {
  const STORAGE_KEY = 'links-motion-setting-v1';
  const validSettings = new Set(['system', 'on', 'off']);
  const root = document.documentElement;

  function systemPrefersReducedMotion() {
    try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches); }
    catch (_) { return false; }
  }

  function readSetting() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (validSettings.has(saved)) return saved;
    } catch (_) { /* Storage may be disabled in private or restricted contexts. */ }
    return 'system';
  }

  function isReduced() {
    if (root.dataset.motion === 'reduced') return true;
    if (root.dataset.motion === 'full') return false;
    return systemPrefersReducedMotion();
  }

  window.SiteMotion = {
    isReduced,
    scrollBehavior: () => isReduced() ? 'auto' : 'smooth'
  };

  function applySetting(setting, message) {
    const safeSetting = validSettings.has(setting) ? setting : 'system';
    root.dataset.motion = safeSetting === 'off' ? 'reduced' : safeSetting === 'on' ? 'full' : 'system';
    const select = document.querySelector('#motion-setting');
    const status = document.querySelector('#site-settings-status');
    if (select) select.value = safeSetting;
    if (status) status.textContent = message || (safeSetting === 'system'
      ? 'Following your system preference.'
      : safeSetting === 'on' ? 'Animations are on.' : 'Animations are off.');
  }

  const initialSetting = readSetting();
  applySetting(initialSetting);

  function initializeControls() {
    const toggle = document.querySelector('#site-settings-toggle');
    const dialog = document.querySelector('#site-settings');
    const select = document.querySelector('#motion-setting');
    if (!toggle || !dialog || !select) return;
    applySetting(initialSetting);

    toggle.addEventListener('click', () => {
      if (!dialog.open) {
        dialog.showModal();
        toggle.setAttribute('aria-expanded', 'true');
        select.focus();
      }
    });

    dialog.addEventListener('close', () => {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    });

    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });

    select.addEventListener('change', () => {
      const setting = validSettings.has(select.value) ? select.value : 'system';
      applySetting(setting);
      try {
        localStorage.setItem(STORAGE_KEY, setting);
        const status = document.querySelector('#site-settings-status');
        if (status) status.textContent = 'Preference saved in this browser.';
      } catch (_) {
        const status = document.querySelector('#site-settings-status');
        if (status) status.textContent = 'Could not save this preference; it will apply for this visit.';
      }
    });
  }

  if (document.querySelector('#motion-setting')) initializeControls();
  else document.addEventListener('DOMContentLoaded', initializeControls, { once: true });
})();
