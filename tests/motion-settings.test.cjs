const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const settingKey = 'links-motion-setting-v1';

function setup({ systemReduced = false, stored = null, blockStorage = false } = {}) {
  const dom = new JSDOM(read('index.html'), {
    url: 'https://sitesforschoolfr.github.io/Planos/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const w = dom.window;
  w.matchMedia = query => ({ matches: query === '(prefers-reduced-motion: reduce)' && systemReduced });
  w.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
  w.HTMLDialogElement.prototype.close = function() {
    this.open = false;
    this.dispatchEvent(new w.Event('close'));
  };
  if (blockStorage) Object.defineProperty(w, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  else if (stored) w.localStorage.setItem(settingKey, stored);
  w.eval(read('assets/language.js'));
  w.eval(read('assets/motion-settings.js'));
  return { dom, window: w, document: w.document };
}

test('animações seguem o sistema por padrão e oferecem controles persistentes On/Off', () => {
  const { dom, window: w, document: d } = setup({ systemReduced: true });
  try {
    const setting = d.querySelector('#motion-setting');
    assert.equal(setting.value, 'system');
    assert.equal(d.documentElement.dataset.motion, 'system');
    assert.equal(w.SiteMotion.isReduced(), true);
    assert.equal(w.SiteMotion.scrollBehavior(), 'auto');

    setting.value = 'on';
    setting.dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.equal(d.documentElement.dataset.motion, 'full');
    assert.equal(w.SiteMotion.isReduced(), false);
    assert.equal(w.SiteMotion.scrollBehavior(), 'smooth');
    assert.equal(w.localStorage.getItem(settingKey), 'on');

    setting.value = 'off';
    setting.dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.equal(d.documentElement.dataset.motion, 'reduced');
    assert.equal(w.SiteMotion.isReduced(), true);
    assert.equal(w.SiteMotion.scrollBehavior(), 'auto');
    assert.equal(w.localStorage.getItem(settingKey), 'off');
  } finally { dom.window.close(); }
});

test('a preferência é aplicada antes da renderização e os controles são ligados após o DOM', () => {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://example.org/',
    runScripts: 'outside-only'
  });
  const w = dom.window;
  const d = w.document;
  try {
    w.matchMedia = () => ({ matches: false });
    w.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
    w.localStorage.setItem(settingKey, 'off');
    w.eval(read('assets/motion-settings.js'));
    assert.equal(d.documentElement.dataset.motion, 'reduced');

    d.body.innerHTML = '<button id="site-settings-toggle" aria-expanded="false"></button><dialog id="site-settings"><select id="motion-setting"><option value="system">System</option><option value="on">On</option><option value="off">Off</option></select><p id="site-settings-status"></p></dialog>';
    d.dispatchEvent(new w.Event('DOMContentLoaded'));
    assert.equal(d.querySelector('#motion-setting').value, 'off');
    d.querySelector('#site-settings-toggle').click();
    assert.equal(d.querySelector('#site-settings').open, true);
    assert.equal(d.querySelector('#site-settings-toggle').getAttribute('aria-expanded'), 'true');
  } finally { dom.window.close(); }
});

test('a escolha salva prevalece sobre o sistema e o painel de configurações é operável', () => {
  const { dom, window: w, document: d } = setup({ systemReduced: true, stored: 'on' });
  try {
    assert.equal(d.querySelector('#motion-setting').value, 'on');
    assert.equal(d.documentElement.dataset.motion, 'full');
    assert.equal(w.SiteMotion.isReduced(), false);

    const toggle = d.querySelector('#site-settings-toggle');
    const dialog = d.querySelector('#site-settings');
    toggle.click();
    assert.equal(dialog.open, true);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    dialog.close();
    assert.equal(dialog.open, false);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(d.activeElement, toggle);
  } finally { dom.window.close(); }
});

test('as configurações de animação são traduzidas para português e espanhol', () => {
  const { dom, window: w, document: d } = setup();
  try {
    d.querySelector('[data-lang="pt-BR"]').click();
    assert.equal(d.querySelector('#site-settings-title').textContent, 'Configurações');
    assert.equal(d.querySelector('#motion-setting option[value="system"]').textContent, 'Preferência do sistema');
    assert.equal(d.querySelector('#site-settings-status').textContent, 'Seguindo a preferência do sistema.');

    d.querySelector('[data-lang="es-ES"]').click();
    assert.equal(d.querySelector('#site-settings-title').textContent, 'Ajustes');
    assert.equal(d.querySelector('#motion-setting option[value="on"]').textContent, 'Activadas');
  } finally { dom.window.close(); }
});

test('o controle continua funcionando quando o armazenamento local está bloqueado', () => {
  const { dom, window: w, document: d } = setup({ blockStorage: true });
  try {
    const setting = d.querySelector('#motion-setting');
    setting.value = 'off';
    assert.doesNotThrow(() => setting.dispatchEvent(new w.Event('change', { bubbles: true })));
    assert.equal(d.documentElement.dataset.motion, 'reduced');
    assert.match(d.querySelector('#site-settings-status').textContent, /Could not save/);
  } finally { dom.window.close(); }
});
