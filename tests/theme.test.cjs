const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const css = fs.readFileSync('assets/minimal.css', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');

test('tema preto usa superfícies escuras explícitas nos dois modos', () => {
  assert.match(css, /html\[data-theme="minimal"\] body \{ background:#000; color:#f0f0f0; color-scheme:dark; \}/);
  assert.match(css, /html\[data-theme="minimal"\] #study,[\s\S]*?html\[data-theme="minimal"\] #links-site \{[\s\S]*?background:#000 !important;[\s\S]*?filter:none !important;/);
  assert.match(css, /#study :is\(\.study-welcome,\.study-benefits,\.study-panel/);
  assert.match(css, /#links-site :is\(\.top,\.hero,\.roulette,\.card/);
  assert.match(css, /#study :is\(button,input,select,textarea\),[\s\S]*?background:#171717 !important/);
  assert.doesNotMatch(css, /filter\s*:[^;]*(?:invert|grayscale)/i);
  assert.match(css, /\.language-menu \{[^}]*background:#292929; color:#f0f0f0;/);
  assert.match(html, /name="theme-color" content="#000000"/);
  assert.match(html, /href="assets\/minimal\.css\?v=black-3"/);
  assert.match(html, /src="assets\/links\.js\?v=ai-2"/);
  assert.match(html, /src="assets\/app\.js\?v=ai-3"/);
  assert.match(html, /src="assets\/motion-settings\.js\?v=motion-1"/);
  assert.match(html, /id="motion-setting"/);
});

test('superfícies calculadas da estação e do catálogo são realmente pretas', () => {
  const dom = new JSDOM(`<html data-theme="minimal"><head><style>${css}</style></head><body><section id="study"><article class="study-panel"><button>Start</button></article></section><div id="links-site"><article class="card">Card</article></div></body></html>`);
  try {
    const { window: w } = dom;
    const { document: d } = w;
    assert.equal(w.getComputedStyle(d.body).backgroundColor, 'rgb(0, 0, 0)');
    assert.equal(w.getComputedStyle(d.querySelector('#study')).backgroundColor, 'rgb(0, 0, 0)');
    assert.equal(w.getComputedStyle(d.querySelector('.study-panel')).backgroundColor, 'rgb(11, 11, 11)');
    assert.equal(w.getComputedStyle(d.querySelector('#links-site')).backgroundColor, 'rgb(0, 0, 0)');
    assert.equal(w.getComputedStyle(d.querySelector('.card')).backgroundColor, 'rgb(11, 11, 11)');
    assert.equal(w.getComputedStyle(d.querySelector('button')).backgroundColor, 'rgb(23, 23, 23)');
    assert.equal(w.getComputedStyle(d.querySelector('#study')).filter, 'none');
  } finally { dom.window.close(); }
});

test('a opção de movimento reduzido desliga animações e transições', () => {
  const dom = new JSDOM(`<html data-motion="reduced"><head><style>${css}</style></head><body><button class="site-settings-close">Close</button></body></html>`);
  try {
    const style = dom.window.getComputedStyle(dom.window.document.querySelector('button'));
    assert.equal(style.animation, 'none');
    assert.equal(style.transition, 'none');
    assert.equal(style.scrollBehavior, 'auto');
  } finally { dom.window.close(); }
});

test('ícones ficam circulares e ações selecionadas usam cápsulas arredondadas', () => {
  const dom = new JSDOM(`<html data-theme="minimal"><head><style>${css}</style></head><body><section id="study"><span class="subject-icon">∑</span><button class="study-primary">Start</button></section><div id="links-site"><span class="card-icon">✦</span><div class="filters"><button aria-pressed="true">Roblox</button></div></div></body></html>`);
  try {
    const { window: w } = dom;
    const { document: d } = w;
    assert.equal(w.getComputedStyle(d.querySelector('.subject-icon')).borderRadius, '50%');
    assert.equal(w.getComputedStyle(d.querySelector('.card-icon')).borderRadius, '50%');
    assert.equal(w.getComputedStyle(d.querySelector('.study-primary')).borderRadius, '999px');
    assert.equal(w.getComputedStyle(d.querySelector('.filters button')).borderRadius, '999px');
  } finally { dom.window.close(); }
});
