const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('SK Tech inclui links completos nas coleções sem novas duplicatas', () => {
  const source = fs.readFileSync(path.join(__dirname, '../assets/links.js'), 'utf8');
  const before = JSON.parse(vm.runInNewContext(source.split('// Links completos das publicações SK Tech;')[0] + '\nJSON.stringify(LINK_GROUPS)'));
  const data = JSON.parse(vm.runInNewContext(source + '\nJSON.stringify({ groups: LINK_GROUPS, batches: SK_TECH_NOV_DEC, dates: [...LINK_DATES] })'));
  // Keep slash/no-slash URL forms distinct; both are intentional in the new batch.
  const key = url => url.replace(/^https?:\/\//i, '');
  const dates = new Map(data.dates);
  const refiledToStudyHub = new Set([
    'https://fklarpers.s3.amazonaws.com/index.html',
    'https://fklarpers.s3.amazonaws.com/index.svg',
    'https://s3.amazonaws.com/fklarpers/index.html'
  ].map(key));
  for (const [category, name, date, lines] of data.batches) {
    const group = data.groups.find(g => g.category === category && g.name === name);
    const old = before.find(g => g.category === category && g.name === name);
    assert.ok(group && group.recent, name);
    for (const url of lines.split('\n')) {
      const moved = refiledToStudyHub.has(key(url));
      const target = moved ? data.groups.find(g => g.category === 'Estudos' && g.name === 'StudyHub') : group;
      const oldTarget = moved ? before.find(g => g.category === 'Estudos' && g.name === 'StudyHub') : old;
      const matches = target.links.split('\n').filter(value => key(value) === key(url));
      const previous = oldTarget ? oldTarget.links.split('\n').filter(value => key(value) === key(url)).length : 0;
      assert.equal(matches.length, Math.max(previous, 1), url);
      const stored = /^https?:\/\//i.test(matches[0]) ? matches[0] : `https://${matches[0]}`;
      assert.ok(dates.get(stored) <= date, url);
    }
  }
});
