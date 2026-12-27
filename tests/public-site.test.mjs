import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const publicPages=['index.html','members.html','previous-members.html','publications.html','lectures.html','resources.html','join.html','lab-notes-privacy.html','posters/index.html','posters/sfn2026-byer/index.html','posters/sfn2026-truong/index.html'];
const languages = [
 {code:'en', prefix:'', label:'English'},
 {code:'zh-TW', prefix:'zh-tw/', label:'繁體中文'},
 {code:'ja', prefix:'ja/', label:'日本語'},
 {code:'ko', prefix:'ko/', label:'한국어'},
 {code:'vi', prefix:'vi/', label:'Tiếng Việt'},
 {code:'id', prefix:'id/', label:'Bahasa Indonesia'},
 {code:'hi', prefix:'hi/', label:'हिन्दी'},
 {code:'ta', prefix:'ta/', label:'தமிழ்'},
];
const pages = [...languages.flatMap(({prefix}) => publicPages.map(page => prefix + page)), 'internal/index.html'];
test('public pages have a complete local navigation and no remote executable resources',async()=>{
 for(const page of pages){const text=await readFile(resolve(root,page),'utf8');assert.match(text,/<meta\b(?=[^>]*\bname=["']referrer["'])(?=[^>]*\bcontent=["']no-referrer["'])[^>]*>/i);assert.match(text,/<h1[ >]/);
  const urls=[...text.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(match=>match[1]);
  for(const [,srcset] of text.matchAll(/\bsrcset="([^"]+)"/g)){
   for(const candidate of srcset.split(','))urls.push(candidate.trim().split(/\s+/)[0]);
  }
  for(const value of urls){
   const url=new URL(value.replaceAll('&amp;','&'),`https://braintimelab.github.io/${page}`);
   if(url.origin!=='https://braintimelab.github.io')continue;
   const path=decodeURIComponent(url.pathname).replace(/^\//,'');const local=resolve(root,path.endsWith('/')?path+'index.html':path||'index.html');assert((await stat(local)).isFile(),`${page}: ${path}`);
  }
  assert(!/<script[^>]+src="https?:/i.test(text));
 }
 const css=await readFile(resolve(root,'assets/site.css'),'utf8');assert(!/@import/.test(css));
});
test('the recruitment page remains accessible from the footer only in site navigation', async () => {
 for (const page of [...pages.filter(p=>p!=='internal/index.html'),'labbook-email.html','labbook-email-privacy.html']) {
  const html=await readFile(resolve(root,page),'utf8');
  const nav=html.match(/<nav [^>]*class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert(nav && nav.includes('resources.html') && nav.includes('tools-link'),page);
  assert.doesNotMatch(nav,/join\.html/,page);
  assert.match(html,/<footer [\s\S]*?href="[^"]*join\.html"/,page);
 }
});

test('public footers keep one email link and a localized X icon alongside GIMBC', async () => {
 for (const {code, prefix} of languages) {
  const copy = code === 'en' ? {} : JSON.parse(await readFile(resolve(root, 'locales', code + '.json'), 'utf8'));
  const label = code === 'en' ? 'Braintime on X' : copy['Braintime on X'];
  assert(label, code);
  for (const page of publicPages) {
   const html = await readFile(resolve(root, prefix + page), 'utf8');
   const footer = html.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)?.[1];
   assert(footer, prefix + page);
   assert.equal((footer.match(/href="mailto:/g) || []).length, 1, prefix + page);
   const links = footer.match(/<div class="footer-links">([\s\S]*?)<\/div>/)?.[1];
   assert(links, prefix + page);
   const home = footer.match(/<div class="footer-lab">([\s\S]*?)<\/div>/)?.[1];
   assert(home, prefix + page);
   assert.match(home, /class="footer-brand"[\s\S]*href="https:\/\/gimbc\.tmu\.edu\.tw\/">[^<]+<\/a>\s*<p>/);
   assert(home.includes('>' + (copy.GIMBC || 'GIMBC') + '</a>'), prefix + page);
   const join = new URL('https://example.org/' + prefix + 'join.html').href;
   const base = 'https://example.org/' + prefix + page;
   assert.deepEqual([...links.matchAll(/href="([^"]+)"/g)].map(m => new URL(m[1],base).href),
    [join, 'mailto:jihwan@tmu.edu.tw', 'https://x.com/braintimelab'], prefix + page);
   assert(links.includes('aria-label="' + label + '"'), prefix + page);
   assert.match(links, /<svg\b[^>]*aria-hidden="true"/);
   assert(links.includes('>'+(copy['Why join?'] || 'Why join?')+'</a>'));
   assert(links.includes('>'+(copy.Contact || 'Contact')+'</a>'));
   assert(footer.includes('href="#main"') && !footer.includes('braintime.tmu.edu.tw'), prefix + page);
  }
 }
});
test('every picker hides Hindi while all translated pages and alternate links remain', async () => {
 const url = (prefix, page) => '/' + (prefix + page).replace(/(^|\/)index\.html$/, '$1');
 for (const page of publicPages) {
  for (const {code, prefix} of languages) {
   const html = await readFile(resolve(root, prefix + page), 'utf8');
   assert(html.includes('<html lang="' + code + '">'), prefix + page);
   assert(html.includes('<link rel="canonical" href="https://braintimelab.github.io' + url(prefix, page) + '">'));
   const picker = html.match(/<details class="language-picker">([\s\S]*?)<\/details>/)?.[1];
   assert(picker, prefix + page);
   const order = [...picker.matchAll(/hreflang="([^"]+)"/g)].map(match => match[1]);
   assert.deepEqual(order, languages.filter(item => item.code !== 'hi').map(item => item.code), prefix + page);
   for (const alternate of languages) {
    const current = code === alternate.code ? ' aria-current="page"' : '';
    const path = url(alternate.prefix, page);
    if (alternate.code === 'hi') assert(!picker.includes('href="' + path + '"'), prefix + page);
    else assert(picker.includes('<a href="' + path + '" lang="' + alternate.code + '" hreflang="' + alternate.code + '"' + current + '>' + alternate.label + '</a>'), prefix + page);
    assert(html.includes('hreflang="' + alternate.code + '" href="https://braintimelab.github.io' + path + '"'));
   }
  }
 }
});
test('published mouse app exactly matches its public asset list and never contains secret credentials',async()=>{
 const list=(await readFile(resolve(root,'mouse-data-files.txt'),'utf8')).trim().split('\n');
 async function files(dir,prefix=''){const result=[];for(const e of await readdir(dir,{withFileTypes:true})){assert(!e.isSymbolicLink());if(e.isDirectory())result.push(...await files(resolve(dir,e.name),prefix+e.name+'/'));else result.push(prefix+e.name);}return result;}
 assert.deepEqual((await files(resolve(root,'mouse-data'))).sort(),list.slice().sort());
 for(const path of list.filter(p=>/\.(js|html|css|json|webmanifest)$/.test(p))){const text=await readFile(resolve(root,'mouse-data',path),'utf8');assert(!/PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{20,}/.test(text));
  for(const match of text.matchAll(/\beyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)){const claims=JSON.parse(Buffer.from(match[1],'base64url').toString());assert.equal(claims.role,'anon');}
 }
});
