const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.resolve(__dirname, '..');
const load = name => fs.readFileSync(path.join(root, name), 'utf8');
const scripts = ['links', 'unblockers', 'study-extra', 'study', 'themes', 'app', 'motion-settings', 'site-tools'].map(name => load(`assets/${name}.js`)).join('\n');
function site(initial = {}, setup = '') {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(load('index.html'), { url: 'https://sitesforschoolfr.github.io/planos/?test=1#test', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const { window } = dom;
  window.matchMedia = query => ({ matches: query === '(pointer: fine)' });
  window.scrollTo = () => {};
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.confirm = () => true;
  for (const [key, value] of Object.entries(initial)) window.localStorage.setItem(key, value);
  window.eval(scripts.replace("const grid = document.querySelector('#grid');", `${setup}\nconst grid = document.querySelector('#grid');`));
  return { dom, window, document: window.document, errors };
}
function submit(window, value) {
  const input = window.document.querySelector('#study-search-input');
  input.value = value;
  window.document.querySelector('#study-search-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

test('estudos, quiz, notas, progresso e cronômetro', () => {
  const { dom, window: w, document: d, errors } = site();
  try {
    assert.equal(w.location.href, 'https://sitesforschoolfr.github.io/Planos/');
    assert.equal(d.querySelector('#study-home').hidden, false);
    assert.equal(d.querySelector('#links-site').hidden, true);
    assert.equal(d.querySelectorAll('#grade option').length, 12);
    assert.match(d.querySelector('#progress-label').textContent, /150/);
    d.querySelector('[data-subject-go="science"]').click();
    assert.equal(d.querySelectorAll('.question').length, 9);
    d.querySelectorAll('.question')[0].querySelectorAll('.answer-options button')[1].click();
    assert.match(d.querySelector('#quiz-count').textContent, /1 de 9/);
    assert.equal(d.querySelector('#progress-total').textContent, '1');
    assert.equal(d.querySelector('.progress-bar').getAttribute('aria-valuenow'), '1');
    d.querySelector('.explanation-toggle').click();
    assert.equal(d.querySelector('.explanation-text').hidden, false);
    d.querySelector('#quiz-shuffle').click();
    assert.equal(d.querySelectorAll('.question').length, 9);
    d.querySelector('#quiz-reset').click();
    assert.match(d.querySelector('#quiz-count').textContent, /0 de 9/);
    d.querySelector('[data-study-tab="home"]').click();
    d.querySelector('#study-notes').value = 'Revisar frações';
    d.querySelector('#study-notes').dispatchEvent(new w.Event('input'));
    assert.equal(w.localStorage.getItem('study-notes-v1'), 'Revisar frações');
    d.querySelector('#timer-duration').value = '5';
    d.querySelector('#timer-duration').dispatchEvent(new w.Event('change'));
    assert.equal(d.querySelector('#timer-display').textContent, '05:00');
    d.querySelector('#timer-toggle').click();
    assert.equal(d.querySelector('#timer-toggle').textContent, 'Pausar');
    d.querySelector('#timer-toggle').click();
    assert.equal(d.querySelector('#timer-status').textContent, 'Pausado.');
    d.querySelector('#timer-reset').click();
    assert.equal(d.querySelector('#timer-display').textContent, '05:00');
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('aba Tools limpa URLs e prepara uma cópia estática sem conteúdo ativo', async () => {
  const { dom, window: w, document: d } = site();
  try {
    const tab = d.querySelector('[data-study-tab="tools"]');
    assert.ok(tab);
    assert.equal(d.querySelector('#study-tools-panel').hidden, true);
    tab.click();
    assert.equal(d.querySelector('#study-tools-panel').hidden, false);

    const input = d.querySelector('#url-cleaner-input');
    input.value = 'Visit https://example.com/a and https://example.com/a, www.example.org/lesson.';
    d.querySelector('#url-cleaner-run').click();
    assert.deepEqual(d.querySelector('#url-cleaner-output').value.split(/\n/), ['https://example.com/a', 'https://www.example.org/lesson']);
    assert.match(d.querySelector('#url-cleaner-status').textContent, /2 unique URLs; removed 1 duplicates/);
    assert.equal(d.querySelector('#url-cleaner-copy').disabled, false);
    assert.equal(w.SiteTools.isPublicHttpUrl('https://example.com'), true);
    assert.equal(w.SiteTools.isPublicHttpUrl('http://127.0.0.1'), false);
    assert.equal(w.SiteTools.isPublicHttpUrl('http://localhost:8080'), false);
    assert.equal(w.SiteTools.isPublicHttpUrl('http://[::ffff:7f00:1]/'), false);
    assert.equal(w.SiteTools.isPublicHttpUrl('http://[2001:db8::1]/'), false);
    assert.equal(w.SiteTools.isPublicHttpUrl('https://[2606:4700:4700::1111]/'), true);

    const safe = w.SiteTools.createSafeSnapshot('<!doctype html><html><head><title>Notes &amp; Maps</title><style>body{display:none}</style></head><body><h1 onclick="alert(1)">Overview</h1><p>Readable <strong>text</strong>.</p><script>alert(1)</script><form><input value="secret"></form><iframe src="https://example.org"></iframe><img src="https://example.org/map.png" alt="map"><a href="javascript:alert(1)">unsafe</a><a href="/reference?q=1">reference</a></body></html>', 'https://example.com/notes/page');
    const parsed = new w.DOMParser().parseFromString(safe.html, 'text/html');
    const main = parsed.querySelector('main');
    assert.equal(safe.title, 'Notes & Maps');
    assert.equal(main.querySelector('script, form, iframe, img, style'), null);
    assert.equal(main.querySelector('h1').hasAttribute('onclick'), false);
    assert.ok(main.textContent.includes('[Image omitted: map]'));
    assert.equal(main.querySelectorAll('a')[0].hasAttribute('href'), false);
    assert.equal(main.querySelectorAll('a')[1].getAttribute('href'), 'https://example.com/reference?q=1');
    assert.match(parsed.querySelector('meta[http-equiv="Content-Security-Policy"]').content, /script-src 'none'/);

    const embedUrl = d.querySelector('#embed-url');
    embedUrl.value = 'https://example.com/embed?x=1&y=2';
    d.querySelector('#embed-label').value = 'Unit "A" & B';
    d.querySelector('#embed-generate').click();
    const wrapperHtml = d.querySelector('#embed-output').value;
    const wrapper = new w.DOMParser().parseFromString(wrapperHtml, 'text/html');
    const frame = wrapper.querySelector('iframe');
    assert.equal(frame.getAttribute('src'), 'https://example.com/embed?x=1&y=2');
    assert.equal(frame.getAttribute('title'), 'Unit "A" & B');
    assert.match(wrapper.body.textContent, /not a proxy or a real copy/i);
    assert.match(wrapper.body.textContent, /X-Frame-Options/i);
    assert.equal(d.querySelector('#embed-copy').disabled, false);
    assert.equal(d.querySelector('#embed-download').disabled, false);
    let copiedWrapper = '';
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copiedWrapper = text; } } });
    d.querySelector('#embed-copy').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copiedWrapper, wrapperHtml);
    let downloadedWrapper = '';
    w.URL.createObjectURL = () => 'blob:iframe-wrapper';
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function() { downloadedWrapper = this.download; };
    d.querySelector('#embed-download').click();
    assert.equal(downloadedWrapper, 'example.com-iframe-wrapper.html');
    embedUrl.value = 'https://localhost/';
    d.querySelector('#embed-generate').click();
    assert.equal(d.querySelector('#embed-output').value, '');
    assert.equal(d.querySelector('#embed-copy').disabled, true);
    assert.match(d.querySelector('#embed-status').textContent, /Local addresses and special networks are blocked/);

    let fetchCalls = 0;
    w.fetch = () => { fetchCalls++; throw new Error('fetch should not run for loopback'); };
    d.querySelector('#snapshot-url').value = 'http://127.0.0.1/';
    d.querySelector('#snapshot-fetch').click();
    assert.equal(fetchCalls, 0);
    assert.match(d.querySelector('#snapshot-status').textContent, /Local addresses and special networks are blocked/);

    const fetchOptions = [];
    w.fetch = async (url, options) => {
      fetchCalls++;
      fetchOptions.push({ url, options });
      return { ok: true, url, headers: { get: () => 'text/html; charset=utf-8' }, text: async () => '<title>Owned page</title><h1>Archive me</h1><script>doNotRun()</script>' };
    };
    d.querySelector('#snapshot-url').value = 'https://example.com/site';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(fetchCalls, 1);
    assert.equal(fetchOptions[0].url, 'https://example.com/site');
    assert.equal(fetchOptions[0].options.mode, 'cors');
    assert.equal(fetchOptions[0].options.credentials, 'omit');
    assert.equal(fetchOptions[0].options.redirect, 'follow');
    assert.equal(fetchOptions[0].options.referrerPolicy, 'no-referrer');
    assert.equal(d.querySelector('#snapshot-preview').hidden, false);
    assert.match(d.querySelector('#snapshot-preview').getAttribute('srcdoc'), /Archive me/);
    assert.doesNotMatch(d.querySelector('#snapshot-preview').getAttribute('srcdoc'), /doNotRun/);
    assert.equal(d.querySelector('#snapshot-download').disabled, false);
    assert.equal(d.querySelector('#snapshot-source-txt-download').disabled, false);
    assert.equal(d.querySelector('#snapshot-source-html-download').disabled, false);
  } finally { dom.window.close(); }
});

test('ferramenta baixa fontes HTML e TXT sem navegar e sanitiza apenas a prévia', async () => {
  const { dom, window: w, document: d } = site();
  try {
    const sourceHtml = '<!doctype html><html><head><title>Owned page</title></head><body><h1>Page text</h1><script>runOnOpen()</script></body></html>';
    const startingUrl = w.location.href;
    const requests = [];
    w.fetch = async (url, options) => {
      requests.push({ url, options });
      return {
        ok: true,
        url: 'https://cdn.example.net/redirected/page.html',
        headers: { get: () => 'text/html; charset=utf-8' },
        text: async () => sourceHtml
      };
    };
    d.querySelector('#snapshot-url').value = 'https://origin.example/page';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    assert.equal(w.location.href, startingUrl, 'direct fetch does not navigate away');
    assert.equal(requests[0].url, 'https://origin.example/page');
    assert.equal(requests[0].options.method, 'GET');
    assert.equal(requests[0].options.mode, 'cors');
    assert.equal(requests[0].options.credentials, 'omit');
    assert.equal(requests[0].options.redirect, 'follow');
    assert.equal(requests[0].options.referrerPolicy, 'no-referrer');
    assert.equal(d.querySelector('#snapshot-preview').hidden, false);
    assert.match(d.querySelector('#snapshot-preview').srcdoc, /Page text/);
    assert.doesNotMatch(d.querySelector('#snapshot-preview').srcdoc, /runOnOpen/);

    const downloadedBlobs = [];
    const downloadedNames = [];
    w.Blob = class {
      constructor(parts, options = {}) {
        this.content = parts.map(part => String(part)).join('');
        this.size = Buffer.byteLength(this.content, 'utf8');
        this.type = options.type || '';
      }
    };
    w.URL.createObjectURL = blob => { downloadedBlobs.push(blob); return `blob:download-${downloadedBlobs.length}`; };
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function() { downloadedNames.push(this.download); };
    d.querySelector('#snapshot-source-txt-download').click();
    d.querySelector('#snapshot-source-html-download').click();
    d.querySelector('#snapshot-download').click();
    assert.deepEqual(downloadedNames.slice(0, 3), ['Owned-page-source.txt', 'Owned-page-source.html', 'Owned-page-snapshot.html']);
    assert.equal(downloadedBlobs[0].content, sourceHtml);
    assert.equal(downloadedBlobs[0].type, 'text/plain;charset=utf-8');
    assert.equal(downloadedBlobs[1].content, sourceHtml);
    assert.equal(downloadedBlobs[1].type, 'text/html;charset=utf-8');
    assert.match(downloadedBlobs[2].content, /Page text/);
    assert.doesNotMatch(downloadedBlobs[2].content, /runOnOpen/);

    const sourceText = '<script>show only as text</script>\nplain text';
    w.fetch = async (url, options) => {
      requests.push({ url, options });
      return {
        ok: true,
        url: 'https://cdn.example.net/raw/page.txt',
        headers: { get: () => 'text/plain; charset=utf-8' },
        text: async () => sourceText
      };
    };
    d.querySelector('#snapshot-url').value = 'https://origin.example/page.txt';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 2);
    assert.equal(d.querySelector('#snapshot-preview').hidden, false);
    assert.match(d.querySelector('#snapshot-preview').srcdoc, /&lt;script&gt;show only as text/);
    assert.doesNotMatch(d.querySelector('#snapshot-preview').srcdoc, /<script>show only as text/);
    d.querySelector('#snapshot-source-txt-download').click();
    d.querySelector('#snapshot-source-html-download').click();
    assert.equal(downloadedBlobs[3].content, sourceText);
    assert.equal(downloadedBlobs[3].type, 'text/plain;charset=utf-8');
    assert.equal(downloadedBlobs[4].content, sourceText);
    assert.equal(downloadedBlobs[4].type, 'text/html;charset=utf-8');
    assert.deepEqual(downloadedNames.slice(3, 5), ['cdn.example.net-source.txt', 'cdn.example.net-source.html']);

    const fileInput = d.querySelector('#snapshot-file');
    const localText = { name: 'local-note.txt', type: 'text/plain', size: 29, text: async () => '<b>plain file content</b>' };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [localText] });
    fileInput.dispatchEvent(new w.Event('change'));
    await new Promise(resolve => setImmediate(resolve));
    assert.match(d.querySelector('#snapshot-preview').srcdoc, /&lt;b&gt;plain file content/);
    d.querySelector('#snapshot-source-txt-download').click();
    assert.equal(downloadedBlobs[5].content, '<b>plain file content</b>');
    assert.equal(downloadedNames[5], 'local-note-source.txt');

    const localHtml = { name: 'local-page.html', type: 'text/plain', size: 70, text: async () => '<title>Local page</title><h1>Saved</h1><script>localCode()</script>' };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [localHtml] });
    fileInput.dispatchEvent(new w.Event('change'));
    await new Promise(resolve => setImmediate(resolve));
    assert.match(d.querySelector('#snapshot-preview').srcdoc, /Saved/);
    assert.doesNotMatch(d.querySelector('#snapshot-preview').srcdoc, /localCode/);
    d.querySelector('#snapshot-source-html-download').click();
    assert.equal(downloadedBlobs[6].content, '<title>Local page</title><h1>Saved</h1><script>localCode()</script>');
    assert.equal(downloadedNames[6], 'Local-page-source.html');

    const unsupportedFile = { name: 'page.pdf', type: 'application/pdf', size: 0, text: async () => 'not supported' };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [unsupportedFile] });
    fileInput.dispatchEvent(new w.Event('change'));
    assert.match(d.querySelector('#snapshot-status').textContent, /Choose a saved \.html, \.htm, or \.txt file/);
    assert.equal(d.querySelector('#snapshot-source-txt-download').disabled, true);
    assert.equal(d.querySelector('#snapshot-source-html-download').disabled, true);

    w.fetch = async () => ({
      ok: true,
      url: 'http://127.0.0.1/private',
      headers: { get: () => 'text/html' },
      text: async () => '<h1>private redirect</h1>'
    });
    d.querySelector('#snapshot-url').value = 'https://origin.example/redirect';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(d.querySelector('#snapshot-preview').hidden, true);
    assert.equal(d.querySelector('#snapshot-source-txt-download').disabled, true);
    assert.match(d.querySelector('#snapshot-status').textContent, /Could not read this URL/);

    let oversizedBodyRead = false;
    w.fetch = async () => ({
      ok: true,
      url: 'https://origin.example/large.txt',
      headers: { get: name => name === 'content-type' ? 'text/plain' : name === 'content-length' ? '1500001' : null },
      text: async () => { oversizedBodyRead = true; return 'ignored'; }
    });
    d.querySelector('#snapshot-url').value = 'https://origin.example/large.txt';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(oversizedBodyRead, false, 'content-length above the cap skips the body');
    assert.match(d.querySelector('#snapshot-status').textContent, /larger than the 1.5 MB limit/);

    w.fetch = async () => ({
      ok: true,
      url: 'https://origin.example/unicode.txt',
      headers: { get: name => name === 'content-type' ? 'text/plain' : null },
      text: async () => 'é'.repeat(750_001)
    });
    d.querySelector('#snapshot-url').value = 'https://origin.example/unicode.txt';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(d.querySelector('#snapshot-status').textContent, /larger than the 1.5 MB limit/);
    assert.equal(d.querySelector('#snapshot-source-txt-download').disabled, true);

    w.TextDecoder = TextDecoder;
    let streamCancelled = false;
    let fallbackTextRead = false;
    let streamReaderRequested = false;
    assert.equal(w.eval('typeof TextDecoder'), 'function');
    const oversizedChunk = new Uint8Array(1_500_001);
    w.fetch = async () => ({
      ok: true,
      url: 'https://origin.example/stream.txt',
      headers: { get: name => name === 'content-type' ? 'text/plain' : null },
      body: { getReader: () => {
        streamReaderRequested = true;
        return {
          read: async () => ({ done: false, value: oversizedChunk }),
          cancel: async () => { streamCancelled = true; },
          releaseLock: () => {}
        };
      } },

      text: async () => { fallbackTextRead = true; return 'should not read'; }
    });
    d.querySelector('#snapshot-url').value = 'https://origin.example/stream.txt';
    d.querySelector('#snapshot-fetch').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(streamReaderRequested, true);
    assert.equal(streamCancelled, true, `stream cancel state; fallback read=${fallbackTextRead}; status=${d.querySelector('#snapshot-status').textContent}`);
    assert.equal(fallbackTextRead, false);
    assert.match(d.querySelector('#snapshot-status').textContent, /larger than the 1.5 MB limit/);
  } finally { dom.window.close(); }
});

test('pesquisa e acesso exato ao modo de links', () => {
  const { dom, window: w, document: d } = site();
  try {
    d.querySelector('[data-study-tab="search"]').click();
    submit(w, 'frações');
    assert.ok(d.querySelectorAll('.study-result').length > 0);
    d.querySelector('.study-result').click();
    assert.equal(d.querySelector('#study-practice').hidden, false);
    d.querySelector('[data-study-tab="search"]').click();
    submit(w, 'obrigado, ryan');
    assert.equal(d.querySelector('#links-site').hidden, true);
    submit(w, 'Obrigado, Ryan ');
    assert.equal(d.querySelector('#links-site').hidden, true);
    submit(w, 'Obrigado, Ryan');
    assert.equal(d.querySelector('#links-site').hidden, false);
    assert.equal(d.querySelector('#study-search-input').value, '');
    w.dispatchEvent(new w.PageTransitionEvent('pageshow', { persisted: true }));
    assert.equal(d.querySelector('#study').hidden, false);
  } finally { dom.window.close(); }
});

test('ao remover favoritos, mantém cartões abertos e foco de teclado', () => {
  const { dom, window: w, document: d } = site();
  try {
    submit(w, 'Obrigado, Ryan');
    const initialDetails = d.querySelector('.card details');
    initialDetails.open = true;
    initialDetails.dispatchEvent(new w.Event('toggle'));
    const buttons = d.querySelectorAll('.card:first-child .favorite');
    buttons[0].click(); buttons[1].click();
    const filter = [...d.querySelectorAll('#filters button')].find(button => button.textContent === 'Favoritos');
    filter.click();
    const details = d.querySelector('#grid details');
    assert.equal(details.open, true);
    const first = d.querySelector('#grid .favorite');
    first.focus(); first.click();
    assert.equal(d.querySelector('#grid details').open, true);
    assert.equal(d.activeElement, d.querySelector('#grid .favorite'));
    d.activeElement.click();
    assert.equal(d.activeElement, filter);
    assert.equal(d.querySelector('#empty').hidden, false);
  } finally { dom.window.close(); }
});

test('preferências antigas não mudam o tema minimalista', () => {
  const { dom, document: d } = site({ 'links-theme-v2': 'void' });
  try {
    assert.equal(d.documentElement.dataset.theme, 'minimal');
    assert.equal(d.querySelector('#links-site').dataset.theme, 'minimal');
    assert.equal(d.querySelector('#theme-settings'), null);
  } finally { dom.window.close(); }
});

test('todos os links têm URL HTTP(S) válida e questões têm alternativas válidas', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  for (const group of groups) for (const line of group.links.split('\n').map(s => s.trim()).filter(Boolean)) {
    const url = new URL(/^https?:\/\//i.test(line) ? line : `https://${line}`);
    assert.ok(['http:', 'https:'].includes(url.protocol));
    assert.ok(url.hostname.includes('.'));
    assert.equal(url.username, ''); assert.equal(url.password, '');
    assert.doesNotMatch(line, /\s|\\/);
  }
  const extra = vm.runInNewContext(load('assets/study-extra.js') + '\nextraStudyQuestions');
  for (const [subject, questions] of Object.entries(extra)) {
    const entries = subject === 'math' ? Object.values(questions).flat() : questions.flat();
    for (const [question, answers, correct, explanation] of entries) {
      assert.ok(question && explanation);
      assert.equal(answers.length, 4);
      assert.equal(new Set(answers).size, 4);
      assert.ok(Number.isInteger(correct) && correct >= 0 && correct < answers.length);
    }
  }
});

test('inclusão de links recusa protocolos inválidos e credenciais', () => {
  for (const url of ['ftp://example.com/path', 'javascript:alert(1)', 'https://user:pass@example.com/', 'https://exa mple.com']) {
    const result = spawnSync(process.execPath, ['scripts/adicionar-link.cjs', url], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 1, url);
    assert.match(result.stderr, /HTTP\(S\) válido/);
  }
});

test('quizzes oferecem questões em todos os anos e matérias', () => {
  const { dom, window: w, document: d } = site();
  try {
    const grade = d.querySelector('#grade');
    const subject = d.querySelector('#subject');
    for (const gradeOption of grade.options) {
      grade.value = gradeOption.value;
      grade.dispatchEvent(new w.Event('change'));
      for (const subjectOption of subject.options) {
        subject.value = subjectOption.value;
        subject.dispatchEvent(new w.Event('change'));
        const questions = d.querySelectorAll('.question');
        assert.ok(questions.length >= 8, `${grade.value}: ${subject.value}`);
        for (const question of questions) assert.equal(question.querySelectorAll('.answer-options button').length, 4);
      }
    }
  } finally { dom.window.close(); }
});

test('navega e apresenta avisos quando o armazenamento local está bloqueado', () => {
  const virtualConsole = new VirtualConsole();
  const errors = [];
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(load('index.html'), { url: 'https://sitesforschoolfr.github.io/Planos/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const w = dom.window, d = w.document;
  try {
    w.matchMedia = () => ({ matches: false });
    w.scrollTo = () => {};
    Object.defineProperty(w, 'localStorage', { get() { throw new Error('blocked'); } });
    w.eval(scripts);
    assert.equal(d.querySelector('#study-home').hidden, false);
    d.querySelector('#study-notes').value = 'anotação';
    d.querySelector('#study-notes').dispatchEvent(new w.Event('input'));
    assert.match(d.querySelector('#notes-status').textContent, /Não foi possível/);
    submit(w, 'Obrigado, Ryan');
    const details = d.querySelector('.card details');
    details.open = true;
    details.dispatchEvent(new w.Event('toggle'));
    d.querySelector('.favorite').click();
    assert.match(d.querySelector('#favorite-status').textContent, /Não foi possível/);
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
});

test('os novos links completos estão nas coleções confirmadas', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const expected = {
    StudyHub: ['dzbjxct0c9fxq.cloudfront.net/', 'brightdesk.s3.us-east-1.amazonaws.com/index.html', 's3.amazonaws.com/brightdesk/index.html', 'brightdesk.s3.amazonaws.com/index.html'],
    'Tung Tung': ['tungtung.beauty', 'tungtung.top', 's3.amazonaws.com/pinepractice/index.html', 's3.us-east-1.amazonaws.com/pinepractice/index.html', 's3-external-1.amazonaws.com/pinepractice/index.html', 'pinepractice.s3.amazonaws.com/index.html'],
    Solara: ['quizharbor.s3.amazonaws.com/index.svg', 'quizharbor.s3.us-east-1.amazonaws.com/index.svg', 's3.amazonaws.com/quizharbor/index.svg', 's3.us-east-1.amazonaws.com/quizharbor/index.svg', 'd352b4vzc2msxr.cloudfront.net/index.svg'],
    Strawberri: ['d3ff66h1gfilcx.cloudfront.net', 's3.amazonaws.com/strawberrii/index.svg', 'strawberrii.s3.amazonaws.com/index.svg', 's3.amazonaws.com/strawberrii/index.html', 'strawberrii.s3.amazonaws.com/index.html'],
    Rook: ['rook.proasist.cl', 's3.amazonaws.com/rooklearn/index.svg', 's3.us-east-1.amazonaws.com/rooklearn/index.svg', 'rooklearn.s3.amazonaws.com/index.svg', 'rooklearn.s3.us-east-1.amazonaws.com/index.svg', 'd1lm38j3y7voha.cloudfront.net/', 'd8eyjoox1mb9w.cloudfront.net/'],
    Sumi: ['s3.amazonaws.com/sumimath/index.html', 'sumimath.s3.amazonaws.com/index.html'],
  };
  const destination = value => {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return `${url.host}${url.pathname}${url.search}${url.hash}`;
  };
  for (const [name, addresses] of Object.entries(expected)) {
    const matching = groups.filter(group => group.name === name);
    assert.equal(matching.length, 1, `coleção única: ${name}`);
    const urls = matching[0].links.split('\n').filter(Boolean).map(destination);
    for (const address of addresses) assert.ok(urls.includes(destination(address)), `${name}: ${address}`);
  }
});

test('BrowOS, Zodiac e Zaka preservam nomes e endereços fornecidos', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const expected = {
    BrowOS: ['http://dqfl8ajrzillq.cloudfront.net/', 'http://browos678.s3.amazonaws.com/index.html', 'http://browos678.s3-website-us-east-1.amazonaws.com/index.html', 'http://s3.amazonaws.com/browos678/index.html', 'http://browos678.s3.amazonaws.com/index.svg', 'http://browos678.s3-website-us-east-1.amazonaws.com/index.svg', 'http://s3.amazonaws.com/browos678/index.svg', 'http://os.daylit.net/', 'http://cdn.jsdelivr.net/gh/picoskids/browos@v1.0.0/index.svg'],
    Zodiac: ['http://xju.veranda.co.id/', 'http://bqgyq.veranda.co.id/', 'http://mfci.veranda.co.id/', 'http://ysj.veranda.co.id/', 'http://zlci.corea.is/', 'http://nqoqk.corea.is/', 'http://hkjl.corea.is/', 'http://zodiac.mlr.ar/', 'http://sfmqa.mlr.ar/', 'http://rwly.mlr.ar/', 'http://dxpfv.mlr.ar/'],
    Zaka: ['http://zakasotuff.s3.us-east-2.amazonaws.com/index.html', 'http://s3.us-east-2.amazonaws.com/zakasotuff/study', 'http://zakasotuff.s3.us-east-2.amazonaws.com/index.xml', 'http://s3.us-east-2.amazonaws.com/zakasotuff/index.xml', 'http://thepawnshop.s3.us-east-2.amazonaws.com/index.html', 'http://s3.us-east-2.amazonaws.com/thepawnshop/index.html', 'http://s3.us-east-2.amazonaws.com/thepawnshop/study', 'http://thepawnshop.s3.us-east-2.amazonaws.com/index.xml', 'http://s3.us-east-2.amazonaws.com/thepawnshop/index.xml', 'http://algebrarelay.s3.us-east-2.amazonaws.com/index.html', 'http://s3.us-east-2.amazonaws.com/algebrarelay/index.html', 'http://s3.us-east-2.amazonaws.com/algebrarelay/study', 'http://algebrarelay.s3.us-east-2.amazonaws.com/index.xml', 'http://s3.us-east-2.amazonaws.com/algebrarelay/index.xml']
  };
  for (const [name, addresses] of Object.entries(expected)) {
    const matching = groups.filter(group => group.name === name);
    assert.equal(matching.length, 1, name);
    assert.deepEqual(Array.from(matching[0].links.split('\n').slice(0, addresses.length)), addresses);
  }
});

test('novos grupos mantêm nomes literais e 2500 URLs numeradas', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  for (const name of ['SolaraOS', 'Strawberri', 'TungTung', 'Rammerhead', 'Desync', 'TGLSC V5', 'Nexora', 'Other Links', 'Tung Tung Club']) {
    assert.equal(groups.filter(group => group.name === name).length, 1, name);
  }
  assert.equal(groups.some(group => group.name === 'Stroberri' || group.name === 'Steobrrii'), false, 'grafias incorretas foram consolidadas em Strawberri');
  const strawberri = groups.find(group => group.category === 'Mais links' && group.name === 'Strawberri');
  assert.ok(strawberri.links.includes('strob.magmaproject.net'));
  assert.ok(strawberri.links.includes('s3.amazonaws.com/strawberrii/index.html'));
  const urls = groups.find(group => group.name === 'Tung Tung Club').links.split('\n');
  assert.equal(urls.length, 2500);
  for (let i = 0; i < urls.length; i++) assert.equal(urls[i], `https://cdn.jsdelivr.net/gh/dxg-links/Dxglinkdrop@main/tungtunggroup.svg?creditstodxgforlinkslikethese!!${i + 1}link`);
});

test('P2P em Jogos contém as 3000 URLs da lista', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const group = groups.find(item => item.name === 'P2P' && item.category === 'Jogos');
  assert.ok(group);
  const links = group.links.split('\n').filter(link => link.startsWith('https://cdn.jsdelivr.net/gh/xzvtps/index-dn372@main/'));
  assert.equal(links.length, 3000);
  assert.equal(new Set(links).size, 3000);
  for (let i = 1; i <= 100; i++) {
    const prefix = `https://cdn.jsdelivr.net/gh/xzvtps/index-dn372@main/v${String(i).padStart(4, '0')}/index.svg?`;
    assert.equal(links.filter(link => link.startsWith(prefix)).length, 30);
  }
  assert.ok(links.includes('https://cdn.jsdelivr.net/gh/xzvtps/index-dn372@main/v0100/index.svg?usp=drive_web&authuser=9810813&resourcekey=Yxo7YCSS&id=246'));
});

test('C00lKid Tech em Jogos preserva os 3459 links fornecidos', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const matching = groups.filter(group => group.name === 'C00lKid Tech');
  assert.equal(matching.length, 1);
  assert.equal(matching[0].category, 'Jogos');
  const links = matching[0].links.split('\n').slice(0, 3459);
  assert.equal(links.length, 3459);
  assert.equal(new Set(links).size, 3459);
  for (let i = 0; i < links.length; i++) {
    assert.equal(links[i], `https://fastly.jsdelivr.net/gh/seattleschools/media@main/batch/Linklet/hourly/20261113000117873/f6b8a5cf4254e295.svg?id=${i + 2}`);
  }
});

test('NYX em Jogos preserva as 2500 URLs na ordem fornecida', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const matching = groups.filter(group => group.name === 'NYX');
  assert.equal(matching.length, 1);
  assert.equal(matching[0].category, 'Jogos');
  const origins = [
    'https://cdn.jsdelivr.net/gh/Firemon303Real/nyx-sf34n@main/',
    'https://fastly.jsdelivr.net/gh/Firemon303Real/nyx-sf34n@main/',
    'https://gcore.jsdelivr.net/gh/Firemon303Real/nyx-sf34n@main/',
    'https://testingcf.jsdelivr.net/gh/Firemon303Real/nyx-sf34n@main/',
    'https://cdn.statically.io/gh/Firemon303Real/nyx-sf34n/main/',
    'https://rawcdn.githack.com/Firemon303Real/nyx-sf34n/main/',
    'https://raw.githack.com/Firemon303Real/nyx-sf34n/main/',
    'https://raw.githubusercontent.com/Firemon303Real/nyx-sf34n/main/',
    'https://esm.sh/gh/Firemon303Real/nyx-sf34n@main/',
    'https://raw.esm.sh/gh/Firemon303Real/nyx-sf34n@main/'
  ];
  const expected = [];
  for (const dir of ['assets', 'dist', 'links', 'public', 'cdn']) {
    for (let version = 1; version <= 25; version++) {
      for (const file of ['nyx.svg', 'app.svg']) {
        for (const origin of origins) expected.push(`${origin}${dir}/v${String(version).padStart(4, '0')}/${file}`);
      }
    }
  }
  const links = matching[0].links.split('\n').slice(0, 2500);
  assert.equal(links.length, 2500);
  assert.equal(new Set(links).size, 2500);
  assert.deepEqual(Array.from(links), expected);
});

test('IMPV2 em Jogos contém os 2500 links fornecidos', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const matching = groups.filter(group => group.name === 'IMPV2');
  assert.equal(matching.length, 1);
  assert.equal(matching[0].category, 'Jogos');
  const urls = matching[0].links.split('\n').slice(0, 2500);
  assert.equal(urls.length, 2500);
  assert.equal(new Set(urls).size, 2500);
  const bases = [
    'https://cdn.jsdelivr.net/gh/donoEla/daily-linkdrops@main/Imp%20Games.svg?',
    'https://fastly.jsdelivr.net/gh/donoEla/daily-linkdrops@main/Imp%20Games.svg?',
    'https://gcore.jsdelivr.net/gh/donoEla/daily-linkdrops@main/Imp%20Games.svg?',
    'https://testingcf.jsdelivr.net/gh/donoEla/daily-linkdrops@main/Imp%20Games.svg?',
    'https://rawcdn.githack.com/donoEla/daily-linkdrops/main/Imp%20Games.svg?',
    'https://raw.githack.com/donoEla/daily-linkdrops/main/Imp%20Games.svg?',
    'https://raw.githubusercontent.com/donoEla/daily-linkdrops/main/Imp%20Games.svg?',
    'https://esm.sh/gh/donoEla/daily-linkdrops@main/Imp%20Games.svg?raw&',
    'https://raw.esm.sh/gh/donoEla/daily-linkdrops@main/Imp%20Games.svg?',
    'https://cdn.staticdelivr.com/gh/donoEla/daily-linkdrops/main/Imp%20Games.svg?',
    'https://ghproxy.net/https://raw.githubusercontent.com/donoEla/daily-linkdrops/main/Imp%20Games.svg?'
  ];
  for (let id = 1; id <= 2500; id++) {
    const mirror = id === 1 ? 2 : id <= 10 ? 1 : Math.ceil((id - 1) / 11) + 1;
    assert.equal(urls[id - 1], `${bases[(id - 1) % 11]}id=${id}&mirror=v${mirror}`);
  }
});

test('aba Melhores mostra as coleções e inclui todos os links originais de Xylora', async () => {
  const { dom, window: w, document: d } = site();
  try {
    const button = [...d.querySelectorAll('#filters button')].find(b => b.textContent === 'Melhores');
    assert.ok(button);
    button.click();
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    const cards = [...d.querySelectorAll('#grid .card')];
    assert.deepEqual(cards.map(card => card.querySelector('h3').textContent), ['Bull33', 'Cherri', 'Fern', 'Xylora', 'Frogiees arcade', 'Duckmath', 'Red Exploit', 'Refract', 'Gust']);
    const xylora = cards[3];
    assert.match(xylora.querySelector('summary').textContent, /^Ver \d+ links$/);
    assert.ok(Number(xylora.querySelector('summary').textContent.match(/\d+/)[0]) > 5);
    for (const card of [cards[0], xylora, cards[7]]) {
      const details = card.querySelector('details');
      details.open = true;
      details.dispatchEvent(new w.Event('toggle'));
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(cards[0].querySelector('a').getAttribute('href'), 'http://superbull.s3.amazonaws.com/index.svg');
    assert.ok([...xylora.querySelectorAll('a')].some(link => link.getAttribute('href') === 'https://xylora.nwmteducationalcoop.org/'));
    assert.equal(cards[7].querySelector('a').getAttribute('href'), 'https://cdn.jsdmirror.com/gh/qsnt/tinythunder46@c15440c436ad8ee3c34576f27dcb1666606da545/refract.svg');
  } finally { dom.window.close(); }
});


test('Todos não repete coleções de Melhores e Stroberri/Steobrrii usam o nome Strawberri', () => {
  const { dom, document: d } = site();
  try {
    const names = [...d.querySelectorAll('#grid .card h3')].map(title => title.textContent);
    assert.equal(new Set(names).size, names.length, 'cada coleção deve aparecer uma única vez em Todos');
    assert.equal(names.filter(name => name === 'Cherri').length, 1);
    assert.equal(names.filter(name => name === 'Strawberri').length, 1);
    assert.equal(names.some(name => name === 'Stroberri' || name === 'Steobrrii'), false);
  } finally { dom.window.close(); }
});

test('Gust preserva todos os 4999 links e Truffled foi removido de Melhores', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  assert.equal(groups.filter(g => g.category === 'Melhores' && g.name === 'Truffled').length, 0);
  const matches = groups.filter(g => g.category === 'Melhores' && g.name === 'Gust');
  assert.equal(matches.length, 1);
  const urls = matches[0].links.split('\n');
  assert.equal(urls.length, 4999);
  for (let i = 0; i < urls.length; i++) {
    assert.equal(urls[i], `https://gcore.jsdelivr.net/gh/mayhem221-tech/gust@main/svg/site.svg?submission_id=89989977&module_item_id=8429&user_id=44192510&download=${i < 2088 ? i + 1 : i + 2}`);
  }
});

test('novos endereços ficam nas coleções correspondentes sem assumir IA', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  for (const [category, name, url] of [
    ['Mais links', 'Sumi', 'quillstudy.s3.amazonaws.com/index.html'],
    ['Mais links', 'Rook', 'aibabyy.s3-external-1.amazonaws.com/index.svg'],
    ['Estudos', 'Tung Tung', 'https://d39syz90mj03qm.cloudfront.net'],
    ['Mais links', 'Achroma', 'judg0kzqjeu.map.azionedge.net'],
    ['Estudos', 'Astral', 'psatprep.s3.amazonaws.com/index.html'],
    ['Mais links', 'Xylora', 'https://kick.aussieflagsandflagpoles.com.au/'],
    ['Estudos', 'Galaxy V7', 'http://wow.atlantapubliceducation.cfd/'],
    ['Mais links', 'Cherri', 'http://yean.atlantapubliceducation.cfd/'],
    ['Estudos', 'Opium', 'https://storage.googleapis.com/gclassroom/study.html']
  ]) {
    const group = groups.find(item => item.category === category && item.name === name);
    assert.ok(group && group.links.split('\n').includes(url), `${name}: ${url}`);
    assert.notEqual(group.aiVerified, true);
    assert.equal(group.aiConfirmed === true, name === 'Xylora', `${name}: marcação de IA`);
  }
});

test('Achroma Oracle Cloud preserva os 5000 links e aparece em IA', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  const group = groups.find(item => item.category === 'Mais links' && item.name === 'Achroma (Oracle Cloud)');
  assert.ok(group);
  assert.equal(group.aiConfirmed, true);
  const urls = group.links.split('\n');
  assert.equal(urls.length, 5000);
  for (let i = 0; i < urls.length; i++) {
    assert.equal(urls[i], `https://objectstorage.uk-london-1.oraclecloud.com/n/lrqakfyhovf5/b/learn-maths-7k2/o/app.html?h=ExasTMlinks${i + 1}`);
  }
  const old = groups.find(item => item.category === 'Mais links' && item.name === 'Achroma');
  assert.ok(old);
  assert.notEqual(old.aiConfirmed, true);
});

test('filtro IA mostra apenas coleções com IA confirmada', () => {
  const { dom, window: w, document: d } = site();
  try {
    const button = [...d.querySelectorAll('#filters button')].find(item => item.textContent === 'IA');
    assert.ok(button);
    button.click();
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    const cards = [...d.querySelectorAll('#grid .card')];
    assert.deepEqual(cards.map(card => card.querySelector('h3').textContent), ['Xylora', 'Achroma (Oracle Cloud)', 'Lucide']);
    assert.equal(cards[2].querySelector('.tag').textContent, 'Mais links');
    assert.match(cards[2].querySelector('summary').textContent, /^Ver 21 links$/);
    const lucide = cards[2].querySelector('details');
    lucide.open = true;
    lucide.dispatchEvent(new w.Event('toggle'));
    assert.equal(cards[2].querySelectorAll('li').length, 21);
    const xylora = cards[0];
    assert.match(xylora.querySelector('summary').textContent, /^Ver \d+ links$/);
    assert.equal(xylora.querySelector('.tag').textContent, 'Mais links');
    const xyloraDetails = xylora.querySelector('details');
    xyloraDetails.open = true;
    xyloraDetails.dispatchEvent(new w.Event('toggle'));
    assert.ok([...xylora.querySelectorAll('a')].some(link => link.getAttribute('href') === 'https://xylora.nwmteducationalcoop.org/'));
    assert.match(cards[1].querySelector('summary').textContent, /^Ver 5000 links$/);
    const details = cards[1].querySelector('details');
    details.open = true;
    details.dispatchEvent(new w.Event('toggle'));
    assert.equal(cards[1].querySelectorAll('li').length, 50);
    assert.equal(cards[1].querySelector('li:first-child a').getAttribute('href'), 'https://objectstorage.uk-london-1.oraclecloud.com/n/lrqakfyhovf5/b/learn-maths-7k2/o/app.html?h=ExasTMlinks1');
  } finally { dom.window.close(); }
});

test('seção Filmes apresenta YouShows e a frase como texto', () => {
  const { dom, window: w, document: d } = site();
  try {
    const button = [...d.querySelectorAll('#filters button')].find(item => item.textContent === 'Filmes');
    assert.ok(button);
    button.click();
    const cards = [...d.querySelectorAll('#grid .card')];
    assert.equal(cards.length, 1);
    assert.equal(cards[0].querySelector('h3').textContent, 'YouShows');
    const details = cards[0].querySelector('details');
    details.open = true;
    details.dispatchEvent(new w.Event('toggle'));
    assert.equal(details.querySelectorAll('a').length, 1);
    assert.equal(details.querySelector('a').getAttribute('href'), 'https://youshows.org');
    const note = details.querySelector('.card-note');
    assert.equal(note.textContent, 'airport absent anger asset alter athlete brave assault amateur bullet camp awesome');
    assert.ok(details.querySelector('ul'));
    assert.equal(note.previousElementSibling.className, 'load-more-links');
    assert.equal(note.querySelector('a'), null);
  } finally { dom.window.close(); }
});

test('tema minimalista é permanente e não contém imagens da série', () => {
  const { dom, window: w, document: d } = site({ 'links-theme-v2': 'kawaii' });
  try {
    for (const code of ['KeyK', 'KeyA']) d.dispatchEvent(new w.KeyboardEvent('keydown', { code, shiftKey: true, bubbles: true }));
    assert.equal(d.documentElement.dataset.theme, 'minimal');
    assert.equal(d.querySelector('#links-site').dataset.theme, 'minimal');
    d.dispatchEvent(new w.KeyboardEvent('keyup', { code: 'KeyA', bubbles: true }));
    d.dispatchEvent(new w.KeyboardEvent('keyup', { code: 'KeyK', bubbles: true }));
    for (const code of ['KeyP', 'KeyA']) d.dispatchEvent(new w.KeyboardEvent('keydown', { code, shiftKey: true, bubbles: true }));
    assert.equal(d.querySelector('#links-site').hidden, false);
    assert.equal(d.documentElement.dataset.theme, 'minimal');
    assert.doesNotMatch(load('index.html'), /mentalista/i);
    assert.doesNotMatch(load('assets/minimal.css'), /mentalista/i);
    assert.match(load('assets/minimal.css'), /prefers-reduced-motion:no-preference/);
    assert.match(load('assets/minimal.css'), /color-scheme:dark/);
    assert.match(load('assets/minimal.css'), /filter:none !important/);
    assert.doesNotMatch(load('assets/minimal.css'), /filter\s*:[^;]*(?:invert|grayscale)/i);
    assert.match(load('assets/minimal.css'), /#links-site :is\(\.top,\.hero,\.roulette,\.card/);
    assert.equal(d.querySelector('.cursor-pointer, .cursor-ring, .sparkle-particle'), null);
    assert.doesNotMatch(load('assets/style.css'), /cursor:\s*(?:none|url\()/);
  } finally { dom.window.close(); }
});

test('roletas sorteiam coleção e link e oferecem abertura segura', () => {
  const { dom, window: w, document: d } = site();
  try {
    w.setTimeout = callback => { callback(); return 1; };
    w.Math.random = () => 0;
    const open = d.querySelector('#roulette-open');
    d.querySelector('#random-game').click();
    assert.equal(open.hidden, false);
    assert.equal(open.href, 'https://eaglercraft.com/');
    assert.equal(open.target, '_blank');
    assert.match(open.rel, /noopener/);
    assert.match(d.querySelector('#roulette-status').textContent, /Eaglercraft/);
    d.querySelector('#random-unblocker').click();
    assert.equal(open.hidden, false);
    assert.match(d.querySelector('#roulette-status').textContent, /Petezah/);
    assert.ok(open.href.startsWith('https://'));
    assert.equal(d.querySelector('#random-unblocker').disabled, false);
  } finally { dom.window.close(); }
});

test('links do Discord são preservados e distribuídos nas coleções', () => {
  const { groups, batch } = vm.runInNewContext(load('assets/links.js') + '\n({ groups: LINK_GROUPS, batch: DISCORD_LINKS })');
  const all = batch.flatMap(([, , links]) => links.split('\n'));
  assert.equal(all.length, 679);
  assert.equal(new Set(all).size, 679);
  const crypto = require('node:crypto');
  assert.equal(crypto.createHash('sha256').update([...all].sort().join('\n')).digest('hex'), '797387ee7fb52bb7fa28ff4b4e4cbfd8bb061308271dbdbc8e10110c85b556e7');
  for (const [category, name, links] of batch) {
    for (const link of links.split('\n')) assert.ok(groups.some(group => group.links.split('\n').includes(link)), link);
  }
  for (const [category, name, url] of [
    ['Melhores', 'Bull33', 'https://bull-33.shentaichiacademy.co.uk/'],
    ['Mais links', 'Other Links', 'https://a2f7ddcd320e.surge.sh/index.svg'],
    ['Mais links', 'Other Links', 'https://gh-proxy.com/https://raw.githubusercontent.com/studyyard/67/8804b901f6fcbad0e10294fbf05d019269f2258a/index.svg'],
    ['Mais links', 'Other Links', 'https://site-g6kxrd8n.myoxypages.com/AppStore%20[1.7.2]'],
    ['Jogos', 'Duck Math', 'https://duck.edu.rusticrivergear.com/'],
    ['Mais links', 'Achroma', 'http://learn-today.govt.hu/'],
    ['Mais links', 'Cherri', 'https://cdn.jsdelivr.net/gh/username9927282/cherrisvg@main/index.svg?2'],
    ['Estudos', 'Revault', 'https://revault.lirr.space/']
  ]) {
    assert.ok(groups.find(g => g.category === category && g.name === name).links.split('\n').includes(url), url);
  }
});

test('reorganização de Other Links preserva todos os endereços sem inventar Ivy', () => {
  const source = load('assets/links.js');
  const marker = '// Reorganização de Other Links:';
  const before = vm.runInNewContext(source.split(marker)[0] + '\nLINK_GROUPS');
  const after = vm.runInNewContext(source + '\nLINK_GROUPS');
  const oldOther = before.find(group => group.name === 'Other Links').links.split('\n');
  const allAfter = new Set(after.flatMap(group => group.links.split('\n')));
  for (const link of oldOther) assert.ok(allAfter.has(link), link);
  const newOther = after.find(group => group.name === 'Other Links').links.split('\n');
  assert.ok(newOther.includes('https://a2f7ddcd320e.surge.sh/index.svg'));
  for (const [name, url] of [
    ['Rammerhead', 'rammer.nana.jonmills.org'],
    ['Edu Rocks', 'https://w-game-library.tribeoftwo.com/'],
    ['Luna', 'http://luna.govt.hu/'],
    ['Void', 'https://void.bagatz.com/'],
    ['WeSlack', 'https://weslack.govt.hu/'],
    ['Cat4z', 'https://cat4z.s3.amazonaws.com/index.html'],
    ['CatClass', 'https://catclass.lirr.space/'],
    ['YukiEDU', 'https://esm.sh/gh/Mtreasur0133-bit/yukiyukiyooo-m9o-1@main/yukiEDU-12.svg'],
    ['LuminalOS', 'https://bbb6b099f5f6.surge.sh/index.svg']
  ]) {
    const group = after.find(item => item.category === 'Mais links' && item.name === name);
    assert.ok(group && group.recent && group.links.split('\n').includes(url), name);
    assert.ok(!newOther.includes(url), name);
  }
  assert.equal(after.some(group => group.name === 'Ivy'), false);
});

test('aba Novos mostra as coleções recentes sem duplicá-las no catálogo', () => {
  const { dom, document: d } = site();
  try {
    const button = [...d.querySelectorAll('#filters button')].find(item => item.textContent === 'Novos');
    assert.ok(button);
    button.click();
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    const names = [...d.querySelectorAll('#grid .card h3')].map(item => item.textContent);
    assert.ok(['GN-Math', 'Aurora', 'Astra', 'Tung Tung', 'StudyHub', 'Cinera', 'Triple T HD', 'Space', 'Rook', 'Kite', 'Utopia', 'Cherri', 'Flver', 'Fern', 'Onyx', 'Sumi', 'Boba', 'SolaraOS', 'Strawberri', 'Rammerhead', 'TGLSC V5', 'Other Links', 'Bull33', 'LuminalOS', 'Edu Rocks', 'WeSlack', 'Luna', 'Void', 'CatClass', 'Cat4z', 'YukiEDU', 'GGR', 'CalcSolver', 'Vale', 'ProxyFox'].every(name => names.includes(name)));
    assert.equal(new Set(names).size, names.length);
    const oldTab = [...d.querySelectorAll('#filters button')].find(item => item.textContent === 'Mais links');
    oldTab.click();
    assert.ok([...d.querySelectorAll('#grid .card h3')].some(item => item.textContent === 'Other Links'));
  } finally { dom.window.close(); }
});

test('links recentes confirmados estão nas coleções corretas', () => {
  const groups = vm.runInNewContext(load('assets/links.js') + '\nLINK_GROUPS');
  for (const [category, name, count] of [['Jogos', 'GGR', 1], ['Estudos', 'CalcSolver', 30]]) {
    const group = groups.find(g => g.category === category && g.name === name);
    assert.ok(group && group.recent);
    assert.equal(group.links.split('\n').length, count);
  }
  const other = groups.find(g => g.category === 'Mais links' && g.name === 'Other Links');
  assert.ok(other.links.includes('https://8be6b8adc2f3.surge.sh/'));
  assert.ok(other.links.includes('https://26dadd391010.surge.sh/'));
  const bull = groups.find(g => g.category === 'Melhores' && g.name === 'Bull33');
  assert.ok(bull.recent);
  assert.ok(bull.links.includes('https://readinghelpsyouthink.ignorelist.com/'));
  assert.ok(bull.links.includes('https://startreading.ixl.alternative.ignorelist.com/'));
});

test('copia links individuais e toda a coleção mesmo com filtro, e informa falhas', async () => {
  const { dom, window: w, document: d } = site();
  try {
    const copied = [];
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied.push(text); } } });
    const search = d.querySelector('#search');
    search.value = 'readinghelpsyouthink.ignorelist.com';
    search.dispatchEvent(new w.Event('input'));
    const card = [...d.querySelectorAll('.card')].find(c => c.querySelector('h3').textContent === 'Bull33');
    assert.ok(card);
    const details = card.querySelector('details');
    details.open = true;
    details.dispatchEvent(new w.Event('toggle'));
    assert.equal(card.querySelectorAll('li').length, 1);
    card.querySelector('.copy-link').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copied[0], 'https://readinghelpsyouthink.ignorelist.com/');
    assert.equal(card.querySelector('.copy-status').textContent, 'Link copiado.');
    card.querySelector('.copy-all').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copied[1].split('\n').length, 33);
    assert.ok(!copied[1].includes('aafxr.sesaech.gob.mx'));
    assert.ok(copied[1].includes('https://startreading.ixl.alternative.ignorelist.com/'));
    assert.match(card.querySelector('.copy-status').textContent, /Todos os links de Bull33/);
    w.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
    card.querySelector('.copy-link').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(card.querySelector('.copy-status').textContent, /Não foi possível copiar/);
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: undefined });
    card.querySelector('.copy-all').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(card.querySelector('.copy-status').textContent, /Não foi possível copiar/);
  } finally { dom.window.close(); }
});

test('abre o site em about:blank e trata bloqueio de pop-up', () => {
  const { dom, window: w, document: d } = site();
  const popup = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'about:blank' });
  try {
    let args;
    w.open = (...values) => { args = values; return null; };
    d.querySelector('#open-blank').click();
    assert.deepEqual(args, ['about:blank', '_blank']);
    assert.match(d.querySelector('#blank-status').textContent, /Permita pop-ups/);
    assert.equal(w.location.hostname, 'sitesforschoolfr.github.io');
    w.open = () => popup.window;
    d.querySelector('#open-blank').click();
    const frame = popup.window.document.querySelector('iframe');
    assert.ok(frame);
    assert.equal(frame.src, 'https://sitesforschoolfr.github.io/Planos/');
    assert.equal(frame.title, 'Links for me');
    assert.equal(popup.window.document.title, 'Links for me');
    assert.ok(d.querySelector('.brand-logo').getAttribute('src').endsWith('logo.svg'));
    assert.ok(d.querySelector('.study-brand-logo').getAttribute('src').endsWith('logo.svg'));
    assert.equal(popup.window.document.querySelector('link[rel=icon]').href, 'https://sitesforschoolfr.github.io/Planos/assets/logo.svg');
  } finally { popup.window.close(); dom.window.close(); }
});


test('abas prioritárias e Antigos por endereço confirmado', async () => {
  const { dom, window: w, document: d } = site({}, "OLD_LINKS.add('https://readinghelpsyouthink.ignorelist.com/');");
  try {
    const buttons = [...d.querySelectorAll('#filters button')];
    assert.deepEqual(buttons.slice(0, 7).map(b => b.dataset.category), ['Todos', 'Novos', 'Jogos', 'Roblox', 'Unblocker', 'Estudos', 'OS']);
    assert.equal(buttons.at(-1).dataset.category, 'Antigos');
    buttons.find(b => b.dataset.category === 'Unblocker').click();
    assert.ok([...d.querySelectorAll('#grid h3')].some(h => h.textContent === 'Petezah'));
    assert.ok(![...d.querySelectorAll('#grid h3')].some(h => h.textContent === 'Eaglercraft'));
    buttons.at(-1).click();
    const search = d.querySelector('#search');
    search.value = 'readinghelpsyouthink.ignorelist.com';
    search.dispatchEvent(new w.Event('input'));
    assert.deepEqual([...d.querySelectorAll('#grid h3')].map(h => h.textContent), ['Bull33']);
    const oldDetails = d.querySelector('#grid .card details');
    oldDetails.open = true;
    oldDetails.dispatchEvent(new w.Event('toggle'));
    assert.equal(d.querySelectorAll('#grid li').length, 1);
    assert.equal(d.querySelector('#grid li a').href, 'https://readinghelpsyouthink.ignorelist.com/');
    let copied;
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } });
    d.querySelector('.copy-all').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copied, 'https://readinghelpsyouthink.ignorelist.com/');
    search.value = '';
    search.dispatchEvent(new w.Event('input'));
    buttons[0].click();
    assert.ok([...d.querySelectorAll('#grid h3')].some(h => h.textContent === 'Other Links'));
    search.value = 'readinghelpsyouthink.ignorelist.com';
    search.dispatchEvent(new w.Event('input'));
    const matchingDetails = d.querySelector('#grid .card details');
    matchingDetails.open = true;
    matchingDetails.dispatchEvent(new w.Event('toggle'));
    assert.ok([...d.querySelectorAll('#grid li a')].some(a => a.href === 'https://readinghelpsyouthink.ignorelist.com/'));
  } finally { dom.window.close(); }
});

test('Antigos não presume datas não informadas', () => {
  const { dom, document: d } = site({}, 'LINK_DATES.clear();');
  try {
    [...d.querySelectorAll('#filters button')].find(b => b.textContent === 'Antigos').click();
    assert.equal(d.querySelectorAll('#grid .card').length, 0);
    assert.match(d.querySelector('#empty').textContent, /data confirmada/);
  } finally { dom.window.close(); }
});


test('links datados de agosto chegam a Antigos após dois meses calendários', () => {
  const source = load('assets/links.js');
  const data = vm.runInNewContext(source + `
({ groups: LINK_GROUPS, dates: LINK_DATES, isOldLink })`);
  assert.ok(data.dates.size >= 123);
  assert.equal(data.isOldLink('https://kaydes.cfd/', new Date(2026, 9, 20)), false);
  assert.equal(data.isOldLink('https://kaydes.cfd/', new Date(2026, 9, 21)), true);
  assert.equal(data.isOldLink('https://kaydes.cfd/', new Date(2026, 10, 14)), true);
  assert.equal(data.isOldLink('https://unknown.example/', new Date(2026, 10, 14)), false);
  assert.equal(data.dates.has('https://schoolisnice.labgarreguevara.com.ar/'), false);
  assert.equal(data.dates.get('https://strawberri.lol/'), '2026-09-01');
  assert.equal(data.isOldLink('https://schoooollledu.bookworm.com.np/', new Date(2026, 10, 22)), false);
  assert.equal(data.isOldLink('https://schoooollledu.bookworm.com.np/', new Date(2026, 10, 23)), true);
  assert.ok(data.groups.find(g => g.category === 'Estudos' && g.name === 'Tung Tung').links.includes('https://kaydes.cfd/'));
  assert.ok(data.groups.find(g => g.category === 'Mais links' && g.name === 'Strawberri').links.includes('https://strawberri.best/'));
});

test('calculadora Difficult abre a coleção somente com entrada exata', () => {
  const { dom, window: w, document: d } = site();
  try {
    w.eval(load('assets/calculator.js'));
    const press = key => d.querySelector(`[data-calc="${key}"]`).click();
    ['6','7','0','0','='].forEach(press);
    assert.equal(d.querySelector('#links-site').hidden, true);
    d.querySelector('#calculator-difficult').click();
    ['6','7','0','0','='].forEach(press);
    assert.equal(d.querySelector('#links-site').hidden, false);
    assert.equal(d.querySelector('#study').hidden, true);
  } finally { dom.window.close(); }
});

test('lotes enviados permanecem em Novos mesmo quando datados antigos', () => {
  const data = vm.runInNewContext(load('assets/links.js') + '\n({ groups: LINK_GROUPS, isOldLink })');
  for (const [category, name, url] of [
    ['Estudos','Tung Tung','https://kaydes.cfd/'],
    ['Estudos','StudyHub','https://stdyhb.jurematoz.com/'],
    ['Mais links','Strawberri','https://strawberri.lol/'],
    ['Mais links','Fern','https://ferndc.s3.amazonaws.com/index.html'],
    ['Mais links','Cherri','https://chrisets.s3.amazonaws.com/index.html'],
    ['Mais links','Vale','http://vale5.tbt.mx/'],
    ['Filmes e séries','Triple T HD','https://triple.nondestructivetesting.ca/']
  ]) {
    const group = data.groups.find(g => g.category === category && g.name === name);
    assert.ok(group?.recent, name);
    assert.ok(group.links.includes(url), url);
  }
  assert.equal(data.isOldLink('https://kaydes.cfd/',new Date(2026,10,14)),true);
});

test('lote SK Tech mantém links verificados em Novos e sem duplicação', () => {
  const data = vm.runInNewContext(load('assets/links.js') + '\n({ groups: LINK_GROUPS, dates: LINK_DATES, isOldLink })');
  for (const [name, url] of [
    ['Tung Tung', 'https://raphaell.b-cdn.net/'], ['Cinera', 'https://cinera.portcityit.org/'],
    ['Rook', 'https://rook.portcityit.org/']
  ]) {
    const group = data.groups.find(g => g.name === name && g.links.includes(url));
    assert.ok(group?.recent, name);
    assert.equal(group.links.split('\n').filter(value => value === url).length, 1);
    assert.equal(data.dates.get(url), '2026-11-23');
    assert.equal(data.isOldLink(url, new Date(2027,0,23)), true);
  }
  const fern = data.groups.find(g => g.category === 'Mais links' && g.name === 'Fern');
  assert.equal(fern.links.split('\n').filter(url => url.replace(/^https?:\/\//,'').replace(/\/$/,'') === 'ferndc.s3.amazonaws.com/index.html').length, 1);
});

test('exporta todos os links correspondentes à busca, incluindo páginas lazy e parâmetros', async () => {
  const p2pUrls = [
    'http://p2p.example/game.svg?campaign=5&mode=classic',
    'https://cdn.jsdelivr.net/gh/example/p2p.svg?raw=1',
    'https://mirror.example/p2p',
    ...Array.from({length: 72}, (_, index) => `https://p2p.example/entry-${index + 1}?page=${index + 1}&mode=study`)
  ];
  const setup = `LINK_GROUPS.splice(0, LINK_GROUPS.length,
    ${JSON.stringify({category:'Jogos', name:'P2P', links:p2pUrls.join('\n')})},
    ${JSON.stringify({category:'Estudos', name:'Study CDN', links:'https://cdn.jsdelivr.net/gh/example/study.svg?version=2&x=y\nhttps://example.org/plain'})}
  );`;
  const {dom, window: w, document: d} = site({}, setup);
  try {
    const copied = [];
    Object.defineProperty(w.navigator, 'clipboard', {configurable:true, value:{writeText:async text=>copied.push(text)}});
    let blob, filename;
    w.URL.createObjectURL = value => {blob=value; return 'blob:search-results'};
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function() { filename=this.download; };

    const actions = d.querySelector('#search-actions');
    const search = d.querySelector('#search');
    const toggle = d.querySelector('#search-toggle');
    assert.equal(actions.hidden, true);
    toggle.click();
    assert.equal(actions.hidden, false);
    assert.equal(d.querySelector('#search-copy').disabled, true);

    search.value = 'P2P';
    search.dispatchEvent(new w.Event('input', {bubbles:true}));
    assert.equal(d.querySelector('#search-copy').disabled, false);
    assert.equal(d.querySelector('#grid .card summary').textContent, 'Ver 75 links');
    assert.equal(d.querySelectorAll('#grid .card li').length, 0, 'o teste deve cobrir links ainda não renderizados por lazy loading');
    d.querySelector('#search-copy').click();
    await new Promise(resolve=>setImmediate(resolve));
    const normalizedP2p = p2pUrls.map(url=>`https://${url.replace(/^https?:\/\//i,'')}`).join('\n');
    assert.equal(copied[0], `P2P\n\n${normalizedP2p}\n`);
    assert.equal(d.querySelector('#search-export-status').textContent, 'Resultados da busca copiados.');

    search.value = 'cdn.jsdelivr.net';
    search.dispatchEvent(new w.Event('input', {bubbles:true}));
    d.querySelector('#search-download').click();
    assert.equal(filename, 'links-cdn-jsdelivr-net.txt');
    const downloaded = await new Promise((resolve,reject)=>{const reader=new w.FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsText(blob);});
    assert.equal(downloaded, 'P2P\n\nhttps://cdn.jsdelivr.net/gh/example/p2p.svg?raw=1\n\nStudy CDN\n\nhttps://cdn.jsdelivr.net/gh/example/study.svg?version=2&x=y\n');

    search.value = 'no-such-link';
    search.dispatchEvent(new w.Event('input', {bubbles:true}));
    assert.equal(d.querySelector('#search-copy').disabled, true);
    assert.equal(d.querySelector('#search-download').disabled, true);
  } finally { dom.window.close(); }
});
