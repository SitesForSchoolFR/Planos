const grid = document.querySelector('#grid');
const filters = document.querySelector('#filters');
const search = document.querySelector('#search');
const searchBox = document.querySelector('#search-box');
const searchToggle = document.querySelector('#search-toggle');
const searchActions = document.querySelector('#search-actions');
const searchCopy = document.querySelector('#search-copy');
const searchDownload = document.querySelector('#search-download');
const searchExportStatus = document.querySelector('#search-export-status');
// Endereços relatados como indisponíveis e que não carregaram nesta checagem.
// Ocultação reversível: falhas de rede ou HTTP podem ser temporárias.
const temporarilyUnavailable = new Set([
  'achcroma.bagatz.com/', 'edu-rocks.bagatz.com/', 'luna.bagatz.com/',
  'lunaris.bagatz.com/',
  'glxy.b-cdn.net/', 'mantle-menu.pages.dev/', 'mineral.surge.sh/',
  'olaraos.s3.amazonaws.com/index.html', 'solaraos.s3.amazonaws.com/index.html',
  's3.amazonaws.com/solaraos/index.html', 's3.amazonaws.com/history-classroom/index.html',
  ...['bravemarble93', 'roughpebble80', 'cozypillow45', 'luckypebble87',
    'fancymaple62', 'boldmuffin94', 'cozymaple26', 'dustylemon10',
    'calmmarble80', 'gentlefalcon86', 'swiftmarble64', 'boldotter99',
    'mellowpillow20', 'cleverribbon38'].map(bucket => `s3.us-east-2.amazonaws.com/${bucket}/index.html`)
]);
function linkIsAvailableForDisplay(value) {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.toLowerCase();
    if (host === 'elysiumeco.net' || host.endsWith('.elysiumeco.net') ||
        host === 'pulsaudio.ro' || host.endsWith('.pulsaudio.ro')) return false;
    return !temporarilyUnavailable.has(`${host}${url.pathname}`);
  } catch (_) { return false; }
}
// Os destaques em Melhores reutilizam a coleção original; só a lista curta destacada muda no filtro.
// Isso evita cartões duplicados em Todos e na exportação, sem perder os endereços selecionados.
const groups = [];
let featuredOrder = 0;
for (const sourceGroup of LINK_GROUPS) {
  const group = {
    ...sourceGroup,
    urls: [...new Set(sourceGroup.links.split('\n').map(value => value.trim()).filter(Boolean)
      .map(value => /^https?:\/\//i.test(value) ? value : `https://${value}`).filter(linkIsAvailableForDisplay))]
  };
  if (!group.urls.length) continue;
  if (group.category === 'Melhores') {
    group.featured = true;
    group.featuredOrder = featuredOrder++;
    group.featuredUrls = group.urls;
    const original = groups.find(item => item.category !== 'Melhores' && item.name === group.name);
    if (original) {
      original.featured = true;
      original.featuredOrder = group.featuredOrder;
      original.featuredUrls = [...new Set([...(original.featuredUrls || []), ...group.urls])];
      original.urls = [...new Set([...original.urls, ...group.urls])];
      if (group.recent === true) original.recent = true;
      if (group.aiConfirmed === true) original.aiConfirmed = true;
      if (group.aiVerified === true) original.aiVerified = true;
      continue;
    }
  }
  groups.push(group);
}
// Cache each collection's lowercase search strings once instead of rebuilding and
// locale-lowercasing tens of thousands of URLs on every keystroke.
for (const group of groups) {
  const searchPrefix = `${group.name} ${group.category} `;
  group.searchTerms = new Map();
  for (const url of group.urls) {
    group.searchTerms.set(url, `${searchPrefix}${url}`.toLocaleLowerCase('pt-BR'));
  }
}
let category = 'Todos';
const favoritesKey = 'links-for-me-favorites-v1';
let favorites = new Set();
try { const saved = JSON.parse(localStorage.getItem(favoritesKey) || '[]'); if (Array.isArray(saved)) favorites = new Set(saved.filter(item => typeof item === 'string')); } catch (_) { /* navegação privada ou armazenamento indisponível */ }
const priorityCategories = ['Todos', 'Novos', 'Jogos', 'Roblox', 'Unblocker', 'Estudos', 'OS'];
// Primeiro as categorias principais, depois filtros gerais e demais categorias, sem repetição.
const fixedCategories = [...priorityCategories, 'Favoritos', 'IA', 'Mais de 1.000 links', 'amazonaws.com'];
const availableCategories = groups.map(group => group.category);
if (groups.some(group => group.featured)) availableCategories.push('Melhores');
const otherCategories = [...new Set(availableCategories)]
  .filter(name => !fixedCategories.includes(name) && name !== 'Antigos')
  .sort((a, b) => a.localeCompare(b, 'pt-BR'));
const categories = [...fixedCategories, ...otherCategories, 'Antigos'];
const OS_COLLECTIONS = new Set(['Mais links|SolaraOS', 'Estudos|Solara', 'Estudos|Aurora', 'Estudos|Revault', 'Estudos|Galaxy V7', 'Mais links|FigureOS', 'Mais links|BrowOS', 'Mais links|Serum OS', 'Mais links|LuminalOS', 'Mais links|Godly OS']);
const ROBLOX_COLLECTION_ORDER = ['Jogos|NYX', 'Mais links|Lucide', 'Roblox|Figureblox', 'Estudos|Opium'];
const ROBLOX_COLLECTIONS = new Map(ROBLOX_COLLECTION_ORDER.map((key, index) => [key, index]));
const icons = { 'Jogos': '✳', 'Estudos': '✿', 'Filmes e séries': '♡', 'Filmes': '♡', 'Roblox': '🎮' };
for (const name of categories) {
  const button = document.createElement('button');
  button.textContent = name;
  button.dataset.category = name;
  button.type = 'button';
  button.setAttribute('aria-pressed', String(name === category));
  button.addEventListener('click', () => { category = name; for (const b of filters.children) b.setAttribute('aria-pressed', String(b === button)); render(); });
  filters.append(button);
}
document.querySelector('#total').textContent = `♡ ${groups.reduce((n,g) => n + g.urls.length, 0)} links na coleção`;
function httpsLinks(text) {
  return text.split('\n').map(value => {
    const url = value.trim();
    if (!url) return '';
    const address = url.replace(/^https?:\/\//i, '');
    const host = address.split(/[/?#]/, 1)[0].toLowerCase();
    // Keep the explicitly supplied HTTP/HTTPS YouTube mirror variants distinct.
    if (host === 'yt.chocolatemoo53.com') return /^https?:\/\//i.test(url) ? url : `https://${address}`;
    // Don't rewrite network-specific endpoints: Tor/I2P services may be HTTP-only.
    if (host.endsWith('.onion') || host.endsWith('.i2p') || host.endsWith('.ygg') || host === 'inv-ygg.nadeko.net') {
      return /^https?:\/\//i.test(url) ? url : `${host.endsWith('.ygg') ? 'https' : 'http'}://${address}`;
    }
    return `https://${address}`;
  }).join('\n');
}
async function copyLinks(text, successMessage, status) {
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Área de transferência indisponível');
    await navigator.clipboard.writeText(httpsLinks(text));
    status.textContent = successMessage;
  } catch (_) {
    status.textContent = 'Não foi possível copiar. Verifique a permissão de acesso à área de transferência do navegador.';
  }
}
let matchedCollections = [];
function serializeMatchedCollections() {
  if (!matchedCollections.length) return '';
  return matchedCollections.map(({name, urls}) => `${name}\n\n${httpsLinks(urls.join('\n'))}`).join('\n\n') + '\n';
}
function updateSearchActions() {
  const available = Boolean(search.value.trim() && matchedCollections.length);
  if (searchCopy) searchCopy.disabled = !available;
  if (searchDownload) searchDownload.disabled = !available;
  if (searchActions) searchActions.hidden = !searchToggle || searchToggle.getAttribute('aria-expanded') !== 'true';
}
if (searchCopy) searchCopy.addEventListener('click', async () => {
  const text = serializeMatchedCollections();
  if (!text) return;
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Área de transferência indisponível');
    await navigator.clipboard.writeText(text);
    if (searchExportStatus) searchExportStatus.textContent = 'Resultados da busca copiados.';
  } catch (_) {
    if (searchExportStatus) searchExportStatus.textContent = 'Não foi possível copiar. Verifique a permissão de acesso à área de transferência do navegador.';
  }
});
if (searchDownload) searchDownload.addEventListener('click', () => {
  const text = serializeMatchedCollections();
  if (!text) return;
  let objectUrl;
  try {
    const file = new Blob([text], {type: 'text/plain;charset=utf-8'});
    objectUrl = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    const slug = search.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'resultados';
    anchor.href = objectUrl; anchor.download = `links-${slug}.txt`;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    if (searchExportStatus) searchExportStatus.textContent = 'Arquivo de resultados preparado para download.';
  } catch (_) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (searchExportStatus) searchExportStatus.textContent = 'Não foi possível criar o arquivo neste navegador.';
  }
});
// O observer mede proximidade da viewport; o navegador decide o culling CSS.
const overscanPixels = Number.isFinite(window.CULLING_OVERSCAN_PX) ? Math.max(0, window.CULLING_OVERSCAN_PX) : 200;
const cullingCounter = document.createElement('p');
cullingCounter.className = 'results culling-counter';
cullingCounter.setAttribute('aria-live', 'off');
document.querySelector('#results').after(cullingCounter);
let cullingObserver = null;
let cullingTargets = new Set();
let nearbyCards = new Set();
let observedCardCount = 0;
function updateCullingCounter() {
  cullingCounter.textContent = `Coleções na viewport + margem de ${overscanPixels}px: ${nearbyCards.size} / ${observedCardCount} no DOM`;
}
function observeCards() {
  const cards = [...grid.querySelectorAll('.card')];
  if (typeof window.IntersectionObserver !== 'function') {
    cullingCounter.textContent = `Coleções no DOM: ${cards.length} (observação da viewport indisponível)`;
    return;
  }
  if (!cullingObserver) {
    cullingObserver = new window.IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!cullingTargets.has(entry.target)) continue;
        if (entry.isIntersecting) nearbyCards.add(entry.target); else nearbyCards.delete(entry.target);
      }
      updateCullingCounter();
    }, { rootMargin: `${overscanPixels}px 0px` });
  }
  cullingObserver.disconnect();
  cullingTargets = new Set(cards);
  nearbyCards.clear();
  observedCardCount = cards.length;
  updateCullingCounter();
  for (const card of cards) cullingObserver.observe(card);
}
let queuedSearchFrame = 0;
function render() {
  if (queuedSearchFrame) {
    window.cancelAnimationFrame?.(queuedSearchFrame);
    queuedSearchFrame = 0;
  }
  const query = search.value.trim().toLocaleLowerCase('pt-BR');
  const openGroups = new Set([...grid.querySelectorAll('.card')].filter(card => card.querySelector('details').open).map(card => card.dataset.group));
  grid.replaceChildren();
  matchedCollections = [];
  if (searchExportStatus) searchExportStatus.textContent = '';
  let count = 0;
  const renderGroups = category === 'Melhores'
    ? groups.filter(group => group.featured).sort((a, b) => a.featuredOrder - b.featuredOrder)
    : category === 'Roblox'
      ? groups.filter(group => ROBLOX_COLLECTIONS.has(`${group.category}|${group.name}`))
        .sort((a, b) => ROBLOX_COLLECTIONS.get(`${a.category}|${a.name}`) - ROBLOX_COLLECTIONS.get(`${b.category}|${b.name}`))
      : groups;
  for (const group of renderGroups) {
    if (category === 'Novos' && group.recent !== true) continue;
    if (category === 'Mais de 1.000 links' && group.urls.length <= 1000) continue;
    if (category === 'OS' && !OS_COLLECTIONS.has(`${group.category}|${group.name}`)) continue;
    if (category === 'IA' && group.aiVerified !== true && group.aiConfirmed !== true) continue;
    if (category === 'Unblocker' && !UNBLOCKER_COLLECTIONS.has(`${group.category}|${group.name}`)) continue;
    if (category === 'Roblox' && !ROBLOX_COLLECTIONS.has(`${group.category}|${group.name}`)) continue;
    if (category !== 'Todos' && category !== 'Favoritos' && category !== 'Novos' && category !== 'IA' && category !== 'OS' && category !== 'Roblox' && category !== 'Unblocker' && category !== 'Antigos' && category !== 'Mais de 1.000 links' && category !== 'amazonaws.com' && category !== 'Melhores' && group.category !== category) continue;
    const sourceUrls = category === 'Melhores' && group.featuredUrls ? group.featuredUrls : group.urls;
    let eligible = sourceUrls;
    if (category === 'Antigos') eligible = group.oldUrls || (group.oldUrls = sourceUrls.filter(url => isOldLink(url)));
    else if (category === 'amazonaws.com') eligible = group.amazonUrls || (group.amazonUrls = sourceUrls.filter(url => url.toLowerCase().includes('amazonaws.com')));
    const matching = !query && category !== 'Favoritos'
      ? eligible
      : eligible.filter(url => (category !== 'Favoritos' || favorites.has(url)) && (!query || group.searchTerms.get(url).includes(query)));
    if (!matching.length) continue;
    matchedCollections.push({name: group.name, urls: matching});
    count++;
    const card = document.createElement('article'); card.className = 'card'; card.dataset.group = JSON.stringify([group.category, group.name]);
    const head = document.createElement('div'); head.className = 'card-head';
    const icon = document.createElement('span'); icon.className = 'card-icon'; icon.textContent = category === 'Roblox' ? '🎮' : icons[group.category] || '✦';
    const info = document.createElement('div');
    const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = category === 'Melhores' ? 'Melhores' : category === 'Roblox' ? 'Roblox' : group.category;
    const title = document.createElement('h3'); title.textContent = group.name;
    info.append(tag, title); head.append(icon, info);
    const details = document.createElement('details'); details.open = openGroups.has(card.dataset.group);
    const summary = document.createElement('summary'); summary.textContent = `Ver ${matching.length} ${matching.length === 1 ? 'link' : 'links'}`;
    const copyStatus = document.createElement('p'); copyStatus.className = 'copy-status'; copyStatus.setAttribute('role', 'status');
    const copyAll = document.createElement('button'); copyAll.type = 'button'; copyAll.className = 'copy-all';
    copyAll.textContent = category === 'Antigos' ? 'Copiar todos os links antigos' : 'Copiar todos os links';
    copyAll.setAttribute('aria-label', `${category === 'Antigos' ? 'Copiar todos os links antigos' : 'Copiar todos os links'} da coleção ${group.name}`);
    copyAll.addEventListener('click', () => copyLinks(eligible.join('\n'), category === 'Antigos' ? `Links antigos de ${group.name} foram copiados.` : `Todos os links de ${group.name} foram copiados.`, copyStatus));
    const download = document.createElement('button'); download.type = 'button'; download.className = 'download-links';
    download.textContent = 'Baixar links (.txt)';
    download.addEventListener('click', () => {
      const content = httpsLinks(eligible.join('\n'));
      const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `${group.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').trim() || 'links'}.txt`;
      document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    });
    const list = document.createElement('ul');
    // Só cria os elementos visíveis quando a coleção é aberta, em páginas pequenas.
    let renderedLinks = 0;
    const pageSize = 50;
    const loadMore = document.createElement('button');
    loadMore.type = 'button'; loadMore.className = 'load-more-links';
    function renderNextPage() {
      const fragment = document.createDocumentFragment();
      const end = Math.min(renderedLinks + pageSize, matching.length);
      for (; renderedLinks < end; renderedLinks++) {
      const url = matching[renderedLinks];
      const li = document.createElement('li'); const link = document.createElement('a');
      link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = url.replace(/^https?:\/\//, '');
      const favorite = document.createElement('button'); favorite.type = 'button'; favorite.className = 'favorite';
      function updateFavorite() {
        const active = favorites.has(url); favorite.textContent = active ? '♥' : '♡';
        favorite.setAttribute('aria-pressed', String(active));
        favorite.setAttribute('aria-label', `${active ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}: ${link.textContent}`);
      }
      updateFavorite();
      favorite.addEventListener('click', () => {
        if (favorites.has(url)) favorites.delete(url); else favorites.add(url);
        try { localStorage.setItem(favoritesKey, JSON.stringify([...favorites])); }
        catch (_) { document.querySelector('#favorite-status').textContent = 'Não foi possível salvar favoritos neste navegador.'; }
        if (category === 'Favoritos') {
          const hadFocus = document.activeElement === favorite;
          const groupKey = card.dataset.group;
          render();
          if (hadFocus) {
            // Mantém o teclado dentro da lista, ou no filtro se não houver outro favorito.
            const sameGroup = [...grid.querySelectorAll('.card')].find(item => item.dataset.group === groupKey);
            if (sameGroup) { const restored = sameGroup.querySelector('details'); restored.open = true; restored.dispatchEvent(new Event('toggle')); }
            const next = sameGroup?.querySelector('.favorite') || grid.querySelector('.favorite');
            if (next) { next.closest('details').open = true; next.focus(); }
            else [...filters.children].find(button => button.dataset.category === 'Favoritos')?.focus();
          }
        }
        else document.querySelectorAll('.favorite').forEach(button => { if (button.dataset.url === url) { const active = favorites.has(url); button.textContent = active ? '♥' : '♡'; button.setAttribute('aria-pressed', String(active)); button.setAttribute('aria-label', `${active ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}: ${link.textContent}`); } });
      });
      favorite.dataset.url = url;
      const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'copy-link';
      copy.textContent = 'Copiar'; copy.setAttribute('aria-label', `Copiar link: ${url}`);
      copy.addEventListener('click', () => copyLinks(url, 'Link copiado.', copyStatus));
      const htmlDownload = document.createElement('button'); htmlDownload.type = 'button'; htmlDownload.className = 'download-html';
      htmlDownload.textContent = 'Baixar HTML'; htmlDownload.setAttribute('aria-label', `Baixar HTML de ${url}`);
      htmlDownload.addEventListener('click', async () => {
        htmlDownload.disabled = true; copyStatus.textContent = 'Tentando baixar o HTML…';
        try {
          const response = await fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow', cache: 'no-store', referrerPolicy: 'no-referrer' });
          if (!response.ok) throw new Error('HTTP');
          const type = response.headers.get('content-type') || '';
          if (type && !/^(text\/html|application\/xhtml\+xml)(?:\s*;|\s*$)/i.test(type)) throw new Error('Não é HTML');
          const source = await response.text();
          if (!/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(source)) throw new Error('Não é HTML');
          const objectUrl = URL.createObjectURL(new Blob([source], { type: 'text/html;charset=utf-8' }));
          const anchor = document.createElement('a'); anchor.href = objectUrl;
          anchor.download = `${new URL(url).hostname.replace(/[^a-zA-Z0-9.-]/g, '-') || 'pagina'}.html`;
          document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
          copyStatus.textContent = 'Download do HTML iniciado. O código bruto pode executar scripts se aberto; confira a pasta de downloads.';
        } catch (_) { copyStatus.textContent = 'O navegador não conseguiu ler o HTML sem abrir a página (CORS, indisponibilidade ou resposta sem HTML). Uma página estática não contorna CORS. Use a aba Tools para tentar uma URL que permita CORS ou selecione um arquivo .html/.txt salvo.'; }
        finally { htmlDownload.disabled = false; }
      });
      li.append(link, copy, htmlDownload, favorite); fragment.append(li);
      }
      list.append(fragment);
      loadMore.hidden = renderedLinks >= matching.length;
      loadMore.textContent = `Mostrar mais links (${renderedLinks}/${matching.length})`;
    }
    loadMore.addEventListener('click', renderNextPage);
    details.addEventListener('toggle', () => { if (details.open && renderedLinks === 0) renderNextPage(); });
    loadMore.hidden = true;
    if (details.open) renderNextPage();
    details.append(summary, copyAll, download, copyStatus, list, loadMore);
    if (group.note) {
      const note = document.createElement('p'); note.className = 'card-note'; note.textContent = group.note;
      details.append(note);
    }
    card.append(head, details); grid.append(card);
  }
  document.querySelector('#results').textContent = `${count} ${count === 1 ? 'coleção encontrada' : 'coleções encontradas'}`;
  document.querySelector('#empty').textContent = category === 'Favoritos' && !query ? 'Você ainda não favoritou nenhum link. ♡' : category === 'IA' && !query ? 'Nenhuma coleção com IA confirmada por enquanto. ♡' : category === 'Antigos' && !query ? 'Ainda não há links antigos com data confirmada.' : 'Nenhum link encontrado. Tente outra busca ♡';
  document.querySelector('#empty').hidden = count !== 0;
  observeCards();
  updateSearchActions();
}
search.addEventListener('input', event => {
  // Coalesce trusted keystrokes to at most one expensive list render per frame.
  if (!event.isTrusted || typeof window.requestAnimationFrame !== 'function') { render(); return; }
  if (queuedSearchFrame) return;
  queuedSearchFrame = window.requestAnimationFrame(() => { queuedSearchFrame = 0; render(); });
});
render();

// O som é opt-in e só é criado depois da interação do visitante.
const soundButton = document.querySelector('#sound');
let soundEnabled = false;
let audioContext;
function chime() {
  if (!soundEnabled) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    const now = audioContext.currentTime;
    for (const [index, frequency] of [659.25, 880].entries()) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + index * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.035, now + index * 0.08 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.08 + 0.17);
      oscillator.connect(gain); gain.connect(audioContext.destination);
      oscillator.start(now + index * 0.08); oscillator.stop(now + index * 0.08 + 0.18);
    }
  } catch (_) { /* O site continua funcionando se o navegador não oferecer áudio. */ }
}
soundButton.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  soundButton.textContent = soundEnabled ? '♪ Som: ligado' : '♪ Som: desligado';
  chime();
});
document.addEventListener('click', event => {
  if (event.target.closest('#filters button, summary, .hero-button')) chime();
});

// A busca pode ser aberta também pelo teclado; permanece aberta enquanto houver texto.
let searchCloseTimer;
searchToggle.addEventListener('click', () => {
  const open = searchToggle.getAttribute('aria-expanded') !== 'true';
  clearTimeout(searchCloseTimer);
  searchToggle.setAttribute('aria-expanded', String(open));
  searchToggle.setAttribute('aria-label', open ? 'Fechar busca' : 'Abrir busca');
  updateSearchActions();
  if (open) {
    search.hidden = false;
    requestAnimationFrame(() => { if (searchToggle.getAttribute('aria-expanded') === 'true') { searchBox.classList.add('is-open'); search.focus(); } });
  } else {
    search.value = ''; render();
    searchBox.classList.remove('is-open');
    searchCloseTimer = setTimeout(() => { search.hidden = true; }, 250);
  }
});
search.addEventListener('keydown', event => { if (event.key === 'Escape') { searchToggle.click(); searchToggle.focus(); } });

// Cada abertura ou retorno do cache começa em estudos; o modo nunca é salvo.
const studyPage = document.querySelector('#study');
const linksSite = document.querySelector('#links-site');
function showMode(showLinks) {
  studyPage.hidden = showLinks; linksSite.hidden = !showLinks;
  document.title = showLinks ? 'Links for me ✿' : 'Study Hobby | Your study space';
  window.scrollTo(0, 0);
}
window.addEventListener('pageshow', event => { if (studyPage && event.persisted) showMode(false); });
document.addEventListener('open-links', () => { if (studyPage) showMode(true); });
// Abre uma nova aba apenas após o clique; não redireciona se o navegador bloquear o pop-up.
document.querySelector('#open-blank').addEventListener('click', () => {
  const status = document.querySelector('#blank-status');
  const blank = window.open('about:blank', '_blank');
  if (!blank) { status.textContent = 'Permita pop-ups para abrir o site em about:blank.'; return; }
  try {
    const doc = blank.document;
    doc.title = 'Links for me';
    const favicon = doc.createElement('link'); favicon.rel = 'icon'; favicon.type = 'image/svg+xml';
    favicon.href = new URL('assets/logo.svg', window.location.href).href; doc.head.append(favicon);
    doc.documentElement.style.height = '100%';
    doc.body.style.cssText = 'margin:0;height:100%;overflow:hidden';
    const frame = doc.createElement('iframe');
    frame.title = 'Links for me';
    frame.style.cssText = 'border:0;width:100%;height:100%';
    frame.addEventListener('load', () => {
      try { frame.contentWindow.document.dispatchEvent(new frame.contentWindow.Event('open-links')); }
      catch (_) { /* A página pode impedir acesso ou incorporação. */ }
    });
    frame.src = window.location.href;
    doc.body.append(frame);
  } catch (_) {
    blank.close();
    status.textContent = 'Não foi possível abrir a nova aba. Tente novamente.';
    return;
  }
  window.location.href = 'https://www.google.com/';
});
const heldKeys = new Set();
document.addEventListener('keydown', event => {
  if (!studyPage) return;
  if (['KeyA', 'KeyY', 'KeyP', 'KeyK'].includes(event.code)) heldKeys.add(event.code);
  if (event.shiftKey && heldKeys.has('KeyA') && heldKeys.has('KeyP') && !event.repeat) {
    event.preventDefault(); heldKeys.clear(); showMode(true);
  } else if (event.shiftKey && heldKeys.has('KeyA') && heldKeys.has('KeyY') && !event.repeat) {
    event.preventDefault(); heldKeys.clear(); showMode(linksSite.hidden);
  }
});
document.addEventListener('keyup', event => heldKeys.delete(event.code));
window.addEventListener('blur', () => heldKeys.clear());
// Evita fragmentos na URL sem quebrar a navegação por teclado.
document.querySelectorAll('[data-scroll]').forEach(link => link.addEventListener('click', event => {
  event.preventDefault();
  const behavior = window.SiteMotion?.scrollBehavior() ?? (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  if (link.dataset.scroll === 'top') window.scrollTo({ top: 0, behavior });
  else document.getElementById(link.dataset.scroll).scrollIntoView({ behavior });
}));
// Normaliza os dois endereços do Pages após a renomeação do repositório; previews locais continuam utilizáveis.
if (location.hostname.toLowerCase() === 'sitesforschoolfr.github.io' && /^\/(?:links|planos)\/?$/i.test(location.pathname) && location.pathname !== '/Planos/') {
  history.replaceState(null, '', '/Planos/');
}

// Sorteio uniforme entre coleções, seguido de sorteio uniforme entre seus links.
const rouletteButtons = [document.querySelector('#random-game'), document.querySelector('#random-unblocker')];
const rouletteStatus = document.querySelector('#roulette-status');
const rouletteOpen = document.querySelector('#roulette-open');
const rouletteWheel = document.querySelector('#roulette-wheel');
function drawLink(kind) {
  const candidates = groups.filter(group => group.urls.length && (kind === 'game'
    ? group.category === 'Jogos'
    : UNBLOCKER_COLLECTIONS.has(`${group.category}|${group.name}`)));
  rouletteOpen.hidden = true;
  rouletteOpen.removeAttribute('href');
  if (!candidates.length) { rouletteStatus.textContent = 'Nenhuma coleção disponível para o sorteio.'; return; }
  const group = candidates[Math.floor(Math.random() * candidates.length)];
  const url = group.urls[Math.floor(Math.random() * group.urls.length)];
  rouletteButtons.forEach(button => { button.disabled = true; });
  rouletteStatus.textContent = 'Girando a roleta…';
  rouletteWheel.classList.remove('spinning');
  void rouletteWheel.offsetWidth;
  rouletteWheel.classList.add('spinning');
  const reduceMotion = window.SiteMotion?.isReduced() ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const duration = reduceMotion ? 0 : 1400;
  window.setTimeout(() => {
    rouletteWheel.classList.remove('spinning');
    rouletteStatus.textContent = `${group.name} — ${url}`;
    rouletteOpen.href = url;
    rouletteOpen.hidden = false;
    rouletteButtons.forEach(button => { button.disabled = false; });
  }, duration);
}
rouletteButtons[0].addEventListener('click', () => drawLink('game'));
rouletteButtons[1].addEventListener('click', () => drawLink('unblocker'));
