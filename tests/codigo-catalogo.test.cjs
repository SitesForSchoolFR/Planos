const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');

test('HTML gerado apresenta catálogo original diretamente, sem disfarce', () => {
  const html=fs.readFileSync('assets/codigo-catalogo.txt','utf8');
  const errors=[]; const console=new VirtualConsole(); console.on('jsdomError', e=>errors.push(e));
  const dom=new JSDOM(html,{url:'https://example.org/',runScripts:'dangerously',virtualConsole:console,beforeParse(w){w.matchMedia=()=>({matches:true});}});
  const d=dom.window.document;
  assert.equal(d.querySelector('#study'),null);
  assert.equal(d.querySelector('#calculator'),null);
  assert.equal(d.querySelector('#links-site').hidden,false);
  assert.ok(d.querySelectorAll('.card').length>0);
  assert.ok(d.querySelector('#source-details'));
  assert.ok([...d.querySelectorAll('#filters button')].some(b=>b.dataset.category==='OS'));
  assert.ok(d.querySelector('#search-copy'));
  assert.ok(d.querySelector('#search-download'));
  const aiFilter=[...d.querySelectorAll('#filters button')].find(button=>button.dataset.category==='IA');
  assert.ok(aiFilter,'AI filter');aiFilter.click();
  assert.ok([...d.querySelectorAll('#grid .card h3')].some(title=>title.textContent==='Lucide'),'Lucide appears in AI');
  assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));
  dom.window.close();
});

test('botão HTML baixa conteúdo permitido e informa bloqueio CORS', async()=>{
  const dom=new JSDOM('<div id="filters"></div><input id="search"><span id="total"></span><div id="grid"></div><span id="results"></span><span id="empty"></span><span id="favorite-status"></span>',{url:'https://example.org/',runScripts:'outside-only'});
  const w=dom.window; let blob, name, opts;
  w.fetch=async (url,options)=>{opts=options;return {ok:true,headers:{get:()=> ''},text:async()=>'<html>teste</html>'}};
  w.URL.createObjectURL=b=>{blob=b;return 'blob:test'};w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){name=this.download};
  const source=fs.readFileSync('assets/app.js','utf8').split('// O som é opt-in')[0];
  w.eval(`const LINK_GROUPS=[{category:'Jogos',name:'Teste',links:'https://example.com/test'}];const UNBLOCKER_COLLECTIONS=new Set();function isOldLink(){return false;}\n${source}`);
  const d=w.document,details=d.querySelector('details');details.open=true;details.dispatchEvent(new w.Event('toggle'));
  assert.equal(d.querySelector('.download-html').textContent,'Baixar HTML');
  d.querySelector('.download-html').click();await new Promise(r=>setImmediate(r));
  assert.equal(opts.mode,'cors');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'follow');assert.equal(opts.referrerPolicy,'no-referrer');assert.equal(name,'example.com.html');assert.match(d.querySelector('.copy-status').textContent,/Download do HTML iniciado/);
  const contents=await new Promise((resolve,reject)=>{const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob)});
  assert.equal(contents,'<html>teste</html>');
  w.fetch=async()=>{throw new TypeError('blocked')};d.querySelector('.download-html').click();await new Promise(r=>setImmediate(r));
  assert.match(d.querySelector('.copy-status').textContent,/CORS/);assert.match(d.querySelector('.copy-status').textContent,/aba Tools/);assert.doesNotMatch(d.querySelector('.copy-status').textContent,/Salvar página/);dom.window.close();
});

test('área do site original mostra e copia o HTML integral', async()=>{
  const dom=new JSDOM('<details id="source-details"><summary>mostrar</summary><textarea id="source-code"></textarea><p id="source-status"></p><button id="source-copy" disabled>copiar</button><button id="source-select" disabled>selecionar</button></details>',{url:'https://example.org/Planos/',runScripts:'outside-only'});
  const w=dom.window; const html=fs.readFileSync('assets/codigo-catalogo.txt','utf8'); let copied;
  w.fetch=async url=>{assert.equal(url,'assets/codigo-catalogo.txt');return {ok:true,text:async()=>html}};
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async value=>{copied=value}}});
  w.eval(fs.readFileSync('assets/source-code.js','utf8'));
  const d=w.document; d.querySelector('details').open=true; d.querySelector('details').dispatchEvent(new w.Event('toggle'));
  await new Promise(r=>setImmediate(r));
  assert.equal(d.querySelector('#source-code').value,html);d.querySelector('#source-copy').click();await new Promise(r=>setImmediate(r));
  assert.equal(copied,html);assert.match(d.querySelector('#source-status').textContent,/copiado/i);dom.window.close();
});

test('HTML copiável também inicia em inglês e com All e New primeiro',()=>{
  const html=fs.readFileSync('assets/codigo-catalogo.txt','utf8');
  const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM(html,{url:'https://example.org/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.matchMedia=()=>({matches:true});w.localStorage.setItem('links-language','pt-BR');}});
  const d=dom.window.document;assert.equal(d.documentElement.lang,'en-US');
  assert.deepEqual([...d.querySelectorAll('#filters button')].slice(0,2).map(b=>b.textContent),['All','New']);
  assert.equal(d.querySelector('#search-copy').textContent,'Copy');
  assert.equal(d.querySelector('#search-download').textContent,'Download');
  assert.equal(d.querySelector('#search-copy').getAttribute('aria-label'),'Copy search results');
  assert.equal(d.querySelector('#search-download').getAttribute('title'),'Download search results');
  assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));dom.window.close();
});
