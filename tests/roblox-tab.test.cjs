const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const expectedGroups = [
  ['Jogos', 'NYX'],
  ['Mais links', 'Lucide'],
  ['Roblox', 'Figureblox'],
  ['Estudos', 'Opium']
];

test('Figureblox is added as a new Roblox collection without replacing existing groups', () => {
  const vmGroups = vm.runInNewContext(`${read('assets/links.js')}\nLINK_GROUPS`);
  const groups = Array.from(vmGroups)
    .filter(group => ['NYX', 'Lucide', 'Figureblox', 'Opium'].includes(group.name))
    .map(group => ({ category: group.category, name: group.name, links: group.links.split('\n'), recent: group.recent }));
  assert.equal(groups.length, expectedGroups.length);
  for (const [category, name] of expectedGroups) assert.ok(groups.some(group => group.category === category && group.name === name), `${category}|${name}`);
  const figureblox = groups.find(group => group.name === 'Figureblox');
  assert.equal(figureblox.recent, true);
  assert.deepEqual(figureblox.links, ['https://engine.fage-softwares.workers.dev/']);
});

test('Roblox tab groups NYX, Lucide, Figureblox, and Opium in order without duplicating All', () => {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(read('index.html'), {
    url: 'https://sitesforschoolfr.github.io/Planos/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole
  });
  const w = dom.window;
  const d = w.document;
  try {
    w.matchMedia = () => ({ matches: false });
    w.scrollTo = () => {};
    w.HTMLElement.prototype.scrollIntoView = () => {};
    w.eval(['links', 'unblockers', 'study-extra', 'study', 'themes', 'app', 'motion-settings', 'site-tools']
      .map(name => read(`assets/${name}.js`)).join('\n'));

    const select = name => [...d.querySelectorAll('#filters button')].find(button => button.dataset.category === name);
    const tab = select('Roblox');
    assert.ok(tab);
    tab.click();
    const cards = [...d.querySelectorAll('#grid .card')];
    assert.deepEqual(cards.map(card => card.querySelector('h3').textContent), ['NYX', 'Lucide', 'Figureblox', 'Opium']);
    assert.ok(cards.every(card => card.querySelector('.tag').textContent === 'Roblox'));

    const figureblox = cards[2];
    const details = figureblox.querySelector('details');
    details.open = true;
    details.dispatchEvent(new w.Event('toggle'));
    assert.deepEqual([...figureblox.querySelectorAll('li a')].map(link => link.href), ['https://engine.fage-softwares.workers.dev/']);

    select('Todos').click();
    const allNames = [...d.querySelectorAll('#grid .card h3')].map(title => title.textContent);
    for (const [, name] of expectedGroups) assert.equal(allNames.filter(item => item === name).length, 1, `${name} appears once in All`);
    select('Novos').click();
    assert.ok([...d.querySelectorAll('#grid .card h3')].some(title => title.textContent === 'Figureblox'));
    assert.deepEqual(errors, []);
  } finally {
    dom.window.close();
  }
});
