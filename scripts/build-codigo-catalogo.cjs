// Gera o catálogo original portátil a partir do site original, sem a página de estudos.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const index = read('index.html');
const control = index.slice(index.indexOf('<div class="language-control">'), index.indexOf('<section id="study"'));
let site = index.slice(index.indexOf('<div class="shell" id="links-site"'), index.lastIndexOf('</body>'));
if (!control || !site.startsWith('<div class="shell"')) throw new Error('Estrutura original não encontrada');
site = site.replace(/data-theme="minimal" hidden(?:="")?>/, 'data-theme="minimal">');
// No HTML portátil, o link de download aponta para o próprio arquivo, então também funciona offline.
site = site.replace('href="assets/codigo-catalogo.txt" download="links-for-me.html"', 'href="" download="links-for-me.html"');
const logo = `data:image/svg+xml;base64,${fs.readFileSync(path.join(root,'assets/logo.svg')).toString('base64')}`;
site = site.replaceAll('assets/logo.svg', logo);
const css = ['assets/style.css','assets/study.css','assets/minimal.css'].map(read).join('\n');
const files = ['assets/links.js','assets/chat-links.js','assets/unblockers.js','assets/themes.js','assets/app.js','assets/export-all.js','assets/language.js','assets/motion-settings.js','assets/source-code.js'];
const scripts = files.map(file => {
  const override = file === 'assets/links.js' ? process.env.CATALOG_SOURCE : file === 'assets/language.js' ? process.env.LANGUAGE_SOURCE : null;
  let source = override ? fs.readFileSync(override, 'utf8') : read(file);
  if (/<\/script/i.test(source)) throw new Error(`Fechamento de script em ${file}`);
  return `<script>\n${source}\n</script>`;
}).join('\n');
const html = `<!doctype html>\n<html lang="en-US" data-theme="minimal"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Links for me</title><link rel="icon" href="${logo}"><style>\n${css}\n</style></head><body>${control}${site}${scripts}</body></html>\n`;
fs.writeFileSync(path.join(root,'assets/codigo-catalogo.txt'),html);
