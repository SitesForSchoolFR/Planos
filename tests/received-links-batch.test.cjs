const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/links.js'), 'utf8');
const data = JSON.parse(vm.runInNewContext(source + '\nJSON.stringify({groups: LINK_GROUPS, received: RECEIVED_COLLECTION_LINKS, latest: RECEIVED_CURRENT_LINKS, next: RECEIVED_NEXT_LINKS})'));
const key = value => value.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();

test('o lote de coleções adiciona só URLs novas, sem duplicatas e marca os grupos como recentes', () => {
  const allUrls = data.groups.flatMap(group => group.links.split('\n').filter(Boolean));
  assert.equal(data.received.length, 4);

  for (const [category, name, lines] of data.received) {
    const group = data.groups.find(item => item.category === category && item.name === name);
    assert.ok(group, `${category}|${name} exists`);
    assert.equal(group.recent, true, `${name} is marked recent`);

    for (const url of lines.split('\n').filter(Boolean)) {
      assert.equal(group.links.split('\n').filter(item => key(item) === key(url)).length, 1, `${name} stores ${url} once`);
      const expectedOccurrences = name === 'Xylora' ? 2 : 1;
      assert.equal(allUrls.filter(item => key(item) === key(url)).length, expectedOccurrences, `${url} appears in its intended collection${name === 'Xylora' ? ' and Xylora highlight' : ''}`);
      if (name === 'Xylora') {
        const featured = data.groups.find(item => item.category === 'Melhores' && item.name === 'Xylora');
        assert.ok(featured, 'the existing Xylora highlight collection remains');
        assert.equal(featured.links.split('\n').filter(item => key(item) === key(url)).length, 1, `Xylora highlight includes ${url} once`);
      }
    }
  }

  assert.equal(data.groups.find(group => group.category === 'Mais links' && group.name === 'Xylora').aiConfirmed, true);
  assert.equal(data.groups.find(group => group.category === 'Jogos' && group.name === 'NYX').links.split('\n').filter(Boolean).length, 2575);
});

test('links abreviados com reticências não são inventados nem adicionados', () => {
  const allUrls = data.groups.flatMap(group => group.links.split('\n').filter(Boolean));
  for (const fragment of [
    'scripturegrove.s3.us-west-2.amazonaws.com/studies',
    'vitalityjournal.s3.us-west-2.amazonaws.com/studies',
    'pilgrimspathway.s3.us-west-2.amazonaws.com/studies'
  ]) assert.ok(!allUrls.some(url => url.includes(fragment)), fragment);
});

test('o lote atual preserva os URLs completos nas coleções e aliases existentes', () => {
  assert.ok(data.latest.length >= 25, 'all groups from the received batch are represented');

  for (const [category, name, lines] of data.latest) {
    const matches = data.groups.filter(item => item.category === category && item.name === name);
    assert.equal(matches.length, 1, `${category}|${name} does not create duplicate cards`);
    const group = matches[0];
    assert.equal(group.recent, true, `${name} is marked recent`);

    for (const url of lines.split('\n').filter(Boolean)) {
      assert.doesNotMatch(url, /…|\\.\\.\\./, `${url} must be complete`);
      const occurrences = group.links.split(/\s+/).filter(item => key(item) === key(url)).length;
      assert.ok(occurrences >= 1 && occurrences <= 2, `${name} contains ${url} once per slash variant`);
    }
  }

  for (const alias of ['Mochi', 'Stella', 'Baba', 'TUNGTUNG', 'Strobeeri', 'DOGEUB', 'QASAR']) {
    assert.equal(data.groups.some(group => group.name === alias), false, `${alias} does not create a duplicate card`);
  }
  assert.equal(data.groups.filter(group => group.category === 'Mais links' && group.name === 'Lunar v2').length, 1);
});

test('URLs com caminhos truncados do lote atual ficam de fora', () => {
  const allUrls = data.groups.flatMap(group => group.links.split(/\s+/).filter(Boolean));
  for (const fragment of [
    'maplelearn.s3.dualstack.us-east-1.amazonaws.com/in…',
    's3.dualstack.us-east-1.amazonaws.com/maplelearn/in…',
    's3.dualstack.us-east-1.amazonaws.com/st3lla/index.…',
    'st3lla.s3-fips.dualstack.us-east-1.amazonaws.com/i…',
    'lessonloft.s3.dualstack.us-east-1.amazonaws.com/in…',
    'strawbloom.s3.dualstack.us-east-1.amazonaws.com/in…',
    's3.dualstack.us-east-1.amazonaws.com/strawbloom/in…'
  ]) assert.ok(!allUrls.some(url => url.includes(fragment)), fragment);
});

test('lote NYX/Xylora e coleções existentes preserva os endereços e evita cartões duplicados', () => {
  assert.equal(data.next.length, 11);

  for (const [category, name, lines] of data.next) {
    const matches = data.groups.filter(group => group.category === category && group.name === name);
    assert.equal(matches.length, 1, `${category}|${name} remains a single collection card`);
    const group = matches[0];
    assert.equal(group.recent, true, `${name} is marked recent`);

    for (const url of lines.split('\n').filter(Boolean)) {
      assert.doesNotMatch(url, /…|\.\.\./, `${url} is complete`);
      const occurrences = group.links.split(/\s+/).filter(value => key(value) === key(url)).length;
      assert.ok(occurrences >= 1 && occurrences <= 2, `${name} contains ${url} once per slash variant`);
    }
  }

  const featured = data.groups.find(group => group.category === 'Melhores' && group.name === 'Xylora');
  const xylora = data.next.find(([category, name]) => category === 'Mais links' && name === 'Xylora')[2];
  for (const url of xylora.split('\n').filter(Boolean)) {
    const occurrences = featured.links.split(/\s+/).filter(value => key(value) === key(url)).length;
    assert.ok(occurrences >= 1 && occurrences <= 2, `Xylora highlight includes ${url}`);
  }
  const fklarpers = data.next.find(([category, name, lines]) => category === 'Estudos' && name === 'StudyHub' && lines.includes('fklarpers'))[2];
  const allUrls = data.groups.flatMap(group => group.links.split(/\s+/).filter(Boolean));
  const tungTung = data.groups.find(group => group.category === 'Estudos' && group.name === 'Tung Tung');
  for (const url of fklarpers.split('\n').filter(Boolean)) {
    assert.equal(allUrls.filter(value => key(value) === key(url)).length, 1, `${url} appears once after being reassigned`);
    assert.equal(tungTung.links.split(/\s+/).some(value => key(value) === key(url)), false, `${url} is no longer misfiled under Tung Tung`);
  }
  for (const alias of ['Stella', 'Mochi']) {
    assert.equal(data.groups.some(group => group.name === alias), false, `${alias} reuses an existing collection card`);
  }
});
