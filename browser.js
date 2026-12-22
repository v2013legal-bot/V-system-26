// WorldConnect1 — motor do navegador: busca páginas por vários caminhos, limpa o HTML
// e entrega um documento seguro (sem scripts do site) para o iframe do OS.
import { LOGO_SVG } from './logo.js';
export { LOGO_SVG };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ───────── Ponte injetada em toda página: links e formulários viram mensagens para o OS ───────── */
const BRIDGE = `<script>(function(){
function post(o){o.wc=1;parent.postMessage(o,'*')}
function nav(u){post({type:'nav',url:u})}
document.addEventListener('click',function(e){
 var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;
 var raw=(a.getAttribute('href')||'').trim();
 if(raw.charAt(0)==='#'){e.preventDefault();var id=decodeURIComponent(raw.slice(1)),el=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);if(el)el.scrollIntoView();else if(!id)scrollTo(0,0);return}
 e.preventDefault();
 if(/^(javascript|mailto|tel|data|blob|sms):/i.test(raw))return;
 nav(raw.slice(0,3)==='wc:'?raw:a.href);
},true);
HTMLFormElement.prototype.submit=function(){this.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))};
document.addEventListener('submit',function(e){
 e.preventDefault();var f=e.target,act=(f.getAttribute('action')||'').trim(),p=new URLSearchParams();
 new FormData(f).forEach(function(v,k){if(typeof v==='string')p.append(k,v)});
 var s=e.submitter;if(s&&s.name&&!p.has(s.name))p.append(s.name,s.value);
 if(act.slice(0,3)==='wc:'){nav(act+(act.indexOf('?')<0?'?':'&')+p.toString());return}
 var u;try{u=new URL(act||'',document.baseURI)}catch(x){return}
 if(!/^https?:$/.test(u.protocol))return;u.search=p.toString();nav(u.href);
},true);
})();<\/script>`;

const BASE_CSS = `*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1c2333}
a{color:#1a56c4}.wrap{max-width:760px;margin:0 auto;padding:22px 18px 40px}`;

function doc(title, body, extraCss = '') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${BASE_CSS}${extraCss}</style>${BRIDGE}</head><body>${body}</body></html>`;
}

/* ───────── Entrada do usuário → URL ───────── */
export function normalizeInput(input) {
  let s = (input || '').trim();
  if (!s) return 'wc://home';
  if (/^wc:\/\//i.test(s)) return s;
  if (s === s.toUpperCase() && /[A-Z]/.test(s)) s = s.toLowerCase(); // teclado virtual só tem maiúsculas
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d+)?([\/?#].*)?$/i.test(s)) return 'http://' + s;
  if (!/\s/.test(s) && /^[\w-]+(\.[\w-]+)+(:\d+)?([\/?#].*)?$/.test(s)) return 'https://' + s;
  return 'wc://search?q=' + encodeURIComponent(s);
}

/* ───────── Rede ───────── */
const PROXIES = [
  (u) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
  (u) => 'https://corsproxy.io/?' + encodeURIComponent(u),
  (u) => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u),
];
async function getText(u, ms = 14000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(u, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('HTTP ' + r.status); const tx = await r.text(); if (!tx || tx.length < 20) throw new Error('vazio'); return tx; }
  finally { clearTimeout(t); }
}
// Tenta direto e por todos os intermediários ao mesmo tempo; vale o primeiro que trouxer HTML de verdade.
export function fetchHtml(url) {
  const tries = [url, ...PROXIES.map((p) => p(url))];
  return Promise.any(tries.map(async (u) => { const tx = await getText(u); if (!/<(html|body|head|div|p|h1|a|table|!doctype)[\s>]/i.test(tx)) throw new Error('não é HTML'); return tx; }));
}
async function readerText(url) { return getText('https://r.jina.ai/' + url, 20000); }

function mdToHtml(md) {
  const inline = (t) => esc(t).replace(/!\[([^\]]*)\]\((https?:[^)\s]+)[^)]*\)/g, '<img alt="$1" src="$2" style="max-width:100%">').replace(/\[([^\]]+)\]\((https?:[^)\s]+)[^)]*\)/g, '<a href="$2">$1</a>');
  return md.split(/\n{2,}/).map((b) => { const h = b.match(/^(#{1,6})\s+(.*)/); if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; return '<p>' + inline(b).replace(/\n/g, '<br>') + '</p>'; }).join('\n');
}

/* ───────── Limpeza do HTML do site ───────── */
export function prepare(html, url) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const title = (d.title || '').trim();
  let base = url; const ob = d.querySelector('base[href]'); if (ob) { try { base = new URL(ob.getAttribute('href'), url).href; } catch (e) {} }
  d.querySelectorAll('noscript').forEach((n) => { if (n.querySelector('img,picture,source,link[rel~=stylesheet],style')) n.replaceWith(...n.childNodes); else n.remove(); });
  d.querySelectorAll('script,iframe,frame,frameset,object,embed,applet,base,meta[http-equiv],link[rel~=preload],link[rel~=prefetch],link[rel~=modulepreload],link[rel~=manifest],link[rel~=dns-prefetch],link[rel~=preconnect]').forEach((n) => n.remove());
  d.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) { const n = a.name; if (n.startsWith('on') || n === 'integrity' || n === 'crossorigin' || n === 'nonce' || n === 'target' || n === 'ping') el.removeAttribute(n); else if ((n === 'href' || n === 'src' || n === 'action') && /^\s*javascript:/i.test(a.value)) el.removeAttribute(n); }
    if (el.tagName === 'IMG' || el.tagName === 'SOURCE') {
      const ds = el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || el.getAttribute('data-original'), cur = el.getAttribute('src');
      if (ds && (!cur || cur.startsWith('data:'))) el.setAttribute('src', ds);
      const dss = el.getAttribute('data-srcset'); if (dss) el.setAttribute('srcset', dss);
      el.removeAttribute('loading');
    }
  });
  const head = d.head || d.documentElement.insertBefore(d.createElement('head'), d.documentElement.firstChild);
  head.insertAdjacentHTML('afterbegin', `<meta charset="utf-8"><meta name="referrer" content="no-referrer"><base href="${esc(base)}">` + (d.querySelector('meta[name=viewport]') ? '' : '<meta name="viewport" content="width=device-width,initial-scale=1">') + '<style>html{background:#fff}</style>' + BRIDGE);
  return { html: '<!DOCTYPE html>' + d.documentElement.outerHTML, title };
}

/* ───────── Páginas internas ───────── */
/* ───────── Motor Python (server.py) — usado automaticamente quando disponível ───────── */
let pyP = null;
export const hasPy = () => (pyP ||= (async () => { try { const c = new AbortController(); setTimeout(() => c.abort(), 1500); const r = await fetch('/api/ping', { signal: c.signal }); const j = await r.json(); return r.ok && j.wc === 1 && j.engine === 'python' ? j : false; } catch (e) { return false; } })());
async function pyFetch(url, kind = 'fetch') {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 45000); let r; try { r = await fetch('api/' + kind + '?url=' + encodeURIComponent(url), { signal: c.signal }); } finally { clearTimeout(t); } if (!r.ok) throw new Error('py ' + r.status);
  let fin = url; try { fin = decodeURIComponent(r.headers.get('X-Final-URL') || url); } catch (e) {} return { text: await r.text(), url: fin };
}
let sitesP = null;
async function recommend(hist, cat) {
  const hosts = [...new Set(hist.map((h) => { try { return new URL(h.url).hostname; } catch (e) { return ''; } }).filter(Boolean))];
  if (await hasPy()) { try { const r = await fetch('api/recommend?n=12&hist=' + encodeURIComponent(hosts.join(',')) + (cat ? '&cat=' + encodeURIComponent(cat) : '')); if (r.ok) return await r.json(); } catch (e) {} }
  try { // reserva em JavaScript (hospedagem sem Python): mesma ideia, catálogo sites.json
    const all = await (sitesP ||= fetch('sites.json').then((r) => r.json())), cats = [...new Set(all.map((x) => x.cat))].sort();
    if (cat) return { sites: all.filter((x) => x.cat === cat), cats };
    const pool = all.filter((x) => !hosts.some((h) => x.url.includes(h.replace(/^www\./, '')))), out = [], cnt = {};
    while (pool.length && out.length < 12) { const w = pool.map((x) => 1 / (1 + (cnt[x.cat] || 0) * 2)), tot = w.reduce((a, b) => a + b); let r = Math.random() * tot, k = 0; while (k < pool.length - 1 && (r -= w[k]) > 0) k++; const [x] = pool.splice(k, 1); out.push(x); cnt[x.cat] = (cnt[x.cat] || 0) + 1; }
    return { sites: out, cats };
  } catch (e) { return { sites: [], cats: [] }; }
}
function homeHtml(bookmarks, rec, cat, py) {
  const tile = (x) => `<a class="t" href="${esc(x.url)}"><span>${x.emoji || '🌐'}</span>${esc(x.name)}<small>${esc(x.cat || '')}</small></a>`;
  const bm = bookmarks.length ? `<h3>★ Favoritos</h3><div class="g">${bookmarks.map((b) => `<a class="t" href="${esc(b.url)}"><span>★</span>${esc((b.title || b.url).slice(0, 26))}</a>`).join('')}</div>` : '';
  const chips = (rec.cats || []).map((c) => `<a class="c${c === cat ? ' on' : ''}" href="wc://home?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join('');
  return doc('WorldConnect1', `<div class="wrap"><div class="hero">${LOGO_SVG}<h1>WorldConnect1</h1><p>Conecte-se com o mundo</p>
<form action="wc://search"><input name="q" placeholder="Pesquise ou digite um endereço…"><button>Buscar</button></form></div>
<div class="chips">${cat ? '<a class="c" href="wc://home">✕ todas</a>' : ''}${chips}</div>
<h3>${cat ? esc(cat) : 'Sugestões para você'} <a class="more" href="wc://home${cat ? '?cat=' + encodeURIComponent(cat) : ''}">${cat ? '' : '🔄 mais sugestões'}</a></h3><div class="g">${(rec.sites || []).map(tile).join('') || '<p>Sem sugestões agora.</p>'}</div>${bm}
<p class="foot">${py ? (py.render ? '🐍 Motor Python ativo · JavaScript dos sites ligado' : '🐍 Motor Python ativo · para ligar o JavaScript dos sites: pip install playwright && playwright install chromium') : 'Modo navegador · rode server.py para o motor Python'}</p></div>`,
  `body{background:linear-gradient(180deg,#eaf3ff,#fff 60%)}.hero{text-align:center;padding:6px 0 14px}.hero svg{width:120px;height:auto}h1{margin:0;font-size:32px;color:#0a2f7a;letter-spacing:.5px}.hero p{margin:4px 0 14px;color:#6b7a99}
form{display:flex;gap:8px;max-width:520px;margin:0 auto}input{flex:1;padding:12px 16px;border:2px solid #b9cdf2;border-radius:24px;font-size:16px;outline:none}input:focus{border-color:#1a56c4}button{padding:0 22px;border:0;border-radius:24px;background:#f2b705;color:#3a2a00;font-weight:700;font-size:15px;cursor:pointer}
h3{color:#33446b;margin:22px 0 10px}.more{font-size:12px;font-weight:400;margin-left:8px}.chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:4px}.c{padding:5px 12px;border-radius:14px;background:#e3ecfb;text-decoration:none;font-size:12px;color:#25407a}.c.on{background:#1a56c4;color:#fff}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}.t{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 8px;background:#fff;border:1px solid #d5e1f7;border-radius:12px;text-decoration:none;color:#1c2333;font-weight:600;font-size:13px;text-align:center}.t span{font-size:26px}.t small{font-weight:400;color:#8190ad;font-size:11px}.t:hover{background:#f1f6ff}.foot{text-align:center;color:#8a96b2;font-size:11px;margin-top:26px}`);
}
function errorHtml(url, msg) {
  return doc('Não foi possível abrir', `<div class="wrap" style="text-align:center;padding-top:50px"><div style="font-size:54px">🌐</div><h2>Não consegui abrir este site agora</h2><p style="color:#5b6785;word-break:break-all">${esc(url)}</p><p style="color:#5b6785">${esc(msg || '')}</p>
<p><a href="${esc(url)}" style="display:inline-block;padding:10px 20px;border-radius:20px;background:#1a56c4;color:#fff;text-decoration:none">Tentar de novo</a> <a href="wc://home" style="display:inline-block;padding:10px 20px;border-radius:20px;background:#eef3fd;text-decoration:none">Início</a></p>
<p style="font-size:13px;color:#7a86a3">Alguns sites exigem login ou rodam inteiros em JavaScript e não aparecem aqui.</p></div>`);
}
async function searchHtml(q) {
  let res = [];
  try { const r = await fetch('/api/search?q=' + encodeURIComponent(q)); if (r.ok) res = (await r.json()).results || []; } catch (e) {}
  if (!res.length) try {
    const tx = await fetchHtml('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q));
    new DOMParser().parseFromString(tx, 'text/html').querySelectorAll('.result').forEach((r) => {
      const a = r.querySelector('.result__a'); if (!a) return; let h = a.getAttribute('href') || ''; const m = h.match(/uddg=([^&]+)/); if (m) h = decodeURIComponent(m[1]); else if (h.startsWith('//')) h = 'https:' + h;
      if (/^https?:/.test(h)) res.push({ t: a.textContent.trim(), u: h, s: (r.querySelector('.result__snippet') || {}).textContent || '' });
    });
  } catch (e) {}
  if (!res.length) {
    try {
      const r = await fetch('https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=15&srsearch=' + encodeURIComponent(q)); const j = await r.json();
      res = j.query.search.map((x) => ({ t: x.title, u: 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(x.title.replace(/ /g, '_')), s: x.snippet.replace(/<[^>]+>/g, '') }));
    } catch (e) {}
  }
  const list = res.length ? res.map((x) => `<div class="r"><a href="${esc(x.u)}">${esc(x.t)}</a><cite>${esc(x.u.slice(0, 80))}</cite><p>${esc((x.s || '').trim())}</p></div>`).join('') : '<p>Nenhum resultado agora. Tente outras palavras.</p>';
  return doc('Busca: ' + q, `<div class="wrap"><form action="wc://search" style="display:flex;gap:8px;margin-bottom:18px"><input name="q" value="${esc(q)}" style="flex:1;padding:10px 14px;border:2px solid #b9cdf2;border-radius:20px;font-size:15px"><button style="padding:0 18px;border:0;border-radius:20px;background:#f2b705;font-weight:700">Buscar</button></form>${list}</div>`,
    '.r{margin:0 0 20px}.r a{font-size:18px;text-decoration:none}.r cite{display:block;color:#2e7d32;font-size:12px;font-style:normal;margin:2px 0}.r p{margin:2px 0;color:#445}');
}

const IMG_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)(\?.*)?$/i;

/** Carrega qualquer endereço (wc://, http, https) e devolve { html, title }. Nunca lança: erro vira página de erro. */
export async function loadPage(url, bookmarks = [], hist = [], js = true) {
  try {
    if (url.startsWith('wc://home')) { const cat = new URL(url.replace('wc://', 'http://wc/')).searchParams.get('cat') || ''; return { html: homeHtml(bookmarks, await recommend(hist, cat), cat, await hasPy()), title: cat || 'Início' }; }
    if (url.startsWith('wc://search')) { const q = new URL(url.replace('wc://', 'http://wc/')).searchParams.get('q') || ''; return { html: await searchHtml(q), title: 'Busca: ' + q }; }
    if (IMG_RE.test(url)) return { html: doc(url, `<div style="background:#111;min-height:100vh;display:flex;align-items:center;justify-content:center"><img src="${esc(url)}" style="max-width:100%;max-height:100vh"></div>`), title: url.split('/').pop() };
    const py = await hasPy();
    if (py) {
      if (js && py.render) { try { const p = await pyFetch(url, 'render'); return prepare(p.text, p.url); } catch (e0) {} }
      try { const p = await pyFetch(url); return prepare(p.text, p.url); } catch (e0) {}
    }
    try { const tx = await fetchHtml(url); return prepare(tx, url); }
    catch (e1) {
      try { const md = await readerText(url); return { html: doc(url, `<div class="wrap"><p style="background:#fff7d6;padding:8px 12px;border-radius:8px;font-size:13px">Modo leitura: este site não pôde ser aberto por completo.</p>${mdToHtml(md)}</div>`), title: url }; }
      catch (e2) { return { html: errorHtml(url, 'O site não respondeu pelos caminhos disponíveis.'), title: 'Sem conexão', error: true }; }
    }
  } catch (e) { return { html: errorHtml(url, String(e && e.message || e)), title: 'Erro', error: true }; }
}
