#!/usr/bin/env python3
"""V_system_26 + WorldConnect1 — servidor local em Python (somente biblioteca padrão).

Uso:  python3 server.py [porta]     →  abra http://localhost:8000

Faz três coisas importantes para o navegador WorldConnect1:
  /api/fetch?url=…     baixa a página por você (sem CORS, sem X-Frame-Options), com redirecionamentos,
                        gzip e detecção de charset
  /api/render?url=…    igual ao fetch, mas executa o JavaScript do site num Chromium invisível (Playwright)
  /api/search?q=…      busca na web (DuckDuckGo → Wikipédia como reserva) e devolve JSON limpo
  /api/recommend?…     recomenda sites variados por categoria, pesando o que você já visita
O resto das requisições serve os arquivos do OS.
"""
import gzip, ipaddress, json, os, queue, random, re, shutil, socket, subprocess, sys, threading, uuid, urllib.error, urllib.parse, urllib.request, zlib
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 WorldConnect1/1.0'
MAX_BYTES = 8 * 1024 * 1024
ALLOW_PRIVATE = os.environ.get('WC_ALLOW_PRIVATE') == '1'  # só para testes locais


def check_url(url):
    """Aceita só http(s) e recusa endereços internos (evita usar o servidor para acessar sua rede local)."""
    p = urllib.parse.urlparse(url)
    if p.scheme not in ('http', 'https') or not p.hostname:
        raise ValueError('endereço inválido')
    if ALLOW_PRIVATE:
        return
    try:
        infos = socket.getaddrinfo(p.hostname, None)
    except socket.gaierror:
        raise ValueError('site não encontrado')
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValueError('endereço interno bloqueado')


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(urllib.parse.urljoin(req.full_url, newurl))
        return super().redirect_request(req, fp, code, msg, headers, newurl)


OPENER = urllib.request.build_opener(SafeRedirect)


def fetch(url, accept='text/html,application/xhtml+xml,*/*;q=0.8'):
    check_url(url)
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': accept, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.7', 'Accept-Encoding': 'gzip, deflate'})
    with OPENER.open(req, timeout=15) as r:
        raw = r.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError('página grande demais')
        enc = (r.headers.get('Content-Encoding') or '').lower()
        if enc == 'gzip':
            raw = gzip.decompress(raw)
        elif enc == 'deflate':
            try: raw = zlib.decompress(raw)
            except zlib.error: raw = zlib.decompress(raw, -zlib.MAX_WBITS)
        ctype = r.headers.get('Content-Type', 'text/html')
        m = re.search(r'charset=([\w-]+)', ctype, re.I) or re.search(rb'<meta[^>]+charset=["\']?([\w-]+)', raw[:4096], re.I)
        cs = (m.group(1).decode() if m and isinstance(m.group(1), bytes) else m.group(1)) if m else 'utf-8'
        try: text = raw.decode(cs, errors='replace')
        except LookupError: text = raw.decode('utf-8', errors='replace')
        return text, r.geturl(), ctype


# ───────── Renderizador: roda o JavaScript dos sites num Chromium sem janela (Playwright) ─────────
# Instale uma vez:  pip install playwright && playwright install chromium
try:
    from playwright.sync_api import sync_playwright
    HAVE_PW = True
except Exception:
    HAVE_PW = False
RENDER = {'state': 'off' if not HAVE_PW else 'starting'}  # off | starting | ready | failed
JOBS = queue.Queue()
UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'


def _render(browser, url):
    check_url(url)
    ctx = browser.new_context(user_agent=UA_BROWSER, locale='pt-BR', viewport={'width': 1280, 'height': 900})
    try:
        def route(r):
            req = r.request
            if req.resource_type in ('media', 'font'):
                return r.abort()
            if req.url.startswith('http'):
                try: check_url(req.url)
                except Exception: return r.abort()
            r.continue_()
        ctx.route('**/*', route)
        page = ctx.new_page()
        page.goto(url, wait_until='domcontentloaded', timeout=20000)
        try: page.wait_for_load_state('networkidle', timeout=7000)
        except Exception: pass
        try:  # rola até o fim para acordar conteúdo "preguiçoso"
            page.evaluate('window.scrollTo(0, document.body.scrollHeight)'); page.wait_for_timeout(400); page.evaluate('window.scrollTo(0, 0)')
        except Exception: pass
        return page.content(), page.url
    finally:
        ctx.close()


def _worker():
    try:
        with sync_playwright() as pw:
            args = ['--no-sandbox'] if hasattr(os, 'geteuid') and os.geteuid() == 0 else []
            browser = pw.chromium.launch(args=args + ['--disable-dev-shm-usage'])
            RENDER['state'] = 'ready'
            while True:
                url, box, ev = JOBS.get()
                try: box['r'] = _render(browser, url)
                except Exception as e: box['e'] = e
                ev.set()
    except Exception as e:
        RENDER['state'] = 'failed'; print('[WorldConnect1] renderizador indisponível:', e)
        while True:  # responde aos pedidos pendentes com erro
            _, box, ev = JOBS.get(); box['e'] = RuntimeError('renderizador indisponível'); ev.set()


def render(url):
    if RENDER['state'] in ('off', 'failed'):
        raise RuntimeError('renderizador indisponível (pip install playwright && playwright install chromium)')
    box, ev = {}, threading.Event(); JOBS.put((url, box, ev))
    if not ev.wait(40): raise RuntimeError('o site demorou demais para carregar')
    if 'e' in box: raise box['e']
    return box['r']


class DDGParser(HTMLParser):
    """Extrai título, link e resumo dos resultados do DuckDuckGo (versão HTML)."""
    def __init__(self):
        super().__init__(); self.res = []; self.cur = None; self.mode = None; self.depth = 0
    def handle_starttag(self, tag, attrs):
        a = dict(attrs); cls = a.get('class') or ''
        if tag == 'a' and 'result__a' in cls:
            self.cur = {'t': '', 'u': a.get('href', ''), 's': ''}; self.res.append(self.cur); self.mode = 't'; self.depth = 1
        elif self.cur is not None and 'result__snippet' in cls:
            self.mode = 's'; self.depth = 1
        elif self.mode and tag not in ('br', 'img'):
            self.depth += 1
    def handle_endtag(self, tag):
        if self.mode:
            self.depth -= 1
            if self.depth <= 0: self.mode = None
    def handle_data(self, d):
        if self.mode and self.cur is not None: self.cur[self.mode] += d


def search(q):
    out = []
    try:
        text, _, _ = fetch('https://html.duckduckgo.com/html/?q=' + urllib.parse.quote(q))
        p = DDGParser(); p.feed(text)
        for r in p.res:
            u = r['u']; m = re.search(r'uddg=([^&]+)', u)
            if m: u = urllib.parse.unquote(m.group(1))
            elif u.startswith('//'): u = 'https:' + u
            if u.startswith('http'): out.append({'t': r['t'].strip(), 'u': u, 's': re.sub(r'\s+', ' ', r['s']).strip()})
    except Exception:
        pass
    if not out:
        try:
            text, _, _ = fetch('https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=15&srsearch=' + urllib.parse.quote(q), 'application/json')
            for x in json.loads(text)['query']['search']:
                out.append({'t': x['title'], 'u': 'https://pt.wikipedia.org/wiki/' + urllib.parse.quote(x['title'].replace(' ', '_')), 's': re.sub(r'<[^>]+>', '', x['snippet'])})
        except Exception:
            pass
    return out


def recommend(hist_hosts, cat=None, n=12):
    """Escolhe sites variados: cada categoria começa com peso 1 e ganha +2 por site que você já visitou nela."""
    with open(os.path.join(ROOT, 'sites.json'), encoding='utf-8') as f:
        sites = json.load(f)
    cats = sorted({s['cat'] for s in sites})
    if cat:
        return [s for s in sites if s['cat'] == cat], cats
    host = lambda u: (urllib.parse.urlparse(u).hostname or '').removeprefix('www.')
    seen = {h.removeprefix('www.') for h in hist_hosts}
    weight = {c: 1.0 for c in cats}
    for s in sites:
        if host(s['url']) in seen: weight[s['cat']] += 2
    pool = [s for s in sites if host(s['url']) not in seen] or sites
    picked, count = [], {}
    while pool and len(picked) < n:
        ws = [weight[s['cat']] / (1 + count.get(s['cat'], 0) * 2) for s in pool]  # evita encher com uma categoria só
        s = random.choices(pool, ws)[0]; pool.remove(s); picked.append(s); count[s['cat']] = count.get(s['cat'], 0) + 1
    random.shuffle(picked)
    return picked, cats


# ───────── Programas .exe (Wine no Linux, direto no Windows) ─────────
EXE_DIR = os.path.join(os.environ.get('V26_HOME') or os.path.join(os.path.expanduser('~'), '.v_system_26'), 'exe')
EXE_MAX = 1024 * 1024 * 1024


def run_exe(exe_id):
    if not re.fullmatch(r'[0-9a-f]{32}', exe_id):
        raise ValueError('programa inválido')
    folder = os.path.join(EXE_DIR, exe_id)
    names = [n for n in os.listdir(folder) if n.lower().endswith('.exe')] if os.path.isdir(folder) else []
    if not names:
        raise ValueError('programa não encontrado; importe de novo')
    path = os.path.join(folder, names[0])
    with open(path, 'rb') as f:
        if f.read(2) != b'MZ':
            raise ValueError('arquivo não é um .exe válido')
    if os.name == 'nt':
        argv = [path]
    else:
        wine = shutil.which('wine') or shutil.which('wine64')
        if not wine:
            raise ValueError('Wine não está instalado')
        argv = [wine, path]
    with open(os.path.join(folder, 'saida.log'), 'ab') as log:
        p = subprocess.Popen(argv, cwd=folder, stdin=subprocess.DEVNULL, stdout=log, stderr=log)
    threading.Thread(target=p.wait, daemon=True).start()
    return p.pid


class Handler(SimpleHTTPRequestHandler):
    def local_request(self):
        """Só a própria interface do OS pode enviar/executar programas (nunca um site aberto no navegador)."""
        port = self.server.server_address[1]
        hosts = {f'127.0.0.1:{port}', f'localhost:{port}'}
        return (self.headers.get('Host') in hosts and self.headers.get('X-V26') == '1'
                and self.headers.get('Origin') in {'http://' + h for h in hosts})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        one = lambda k: (q.get(k) or [''])[0]
        if not self.local_request():
            return self.send_json({'error': 'pedido recusado'}, 403)
        try:
            if u.path == '/api/exe/upload':
                size = int(self.headers.get('Content-Length') or 0)
                if not 0 < size <= EXE_MAX:
                    return self.send_json({'error': 'tamanho inválido (máx. 1 GB)'}, 413)
                name = re.sub(r'[^\w. ()-]', '_', os.path.basename(one('name'))).lstrip('.') or 'programa.exe'
                if not name.lower().endswith('.exe'):
                    raise ValueError('apenas arquivos .exe')
                exe_id = uuid.uuid4().hex
                folder = os.path.join(EXE_DIR, exe_id)
                os.makedirs(folder)
                with open(os.path.join(folder, name), 'wb') as f:
                    while size:
                        chunk = self.rfile.read(min(size, 1 << 20))
                        if not chunk:
                            shutil.rmtree(folder, ignore_errors=True)
                            raise ValueError('envio interrompido')
                        f.write(chunk); size -= len(chunk)
                return self.send_json({'id': exe_id})
            if u.path == '/api/exe/run':
                return self.send_json({'pid': run_exe(one('id'))})
            return self.send_json({'error': 'rota desconhecida'}, 404)
        except Exception as e:
            self.send_json({'error': str(e) or e.__class__.__name__}, 400)

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if not u.path.startswith('/api/'):
            return super().do_GET()
        q = urllib.parse.parse_qs(u.query)
        one = lambda k, d='': (q.get(k) or [d])[0]
        try:
            if u.path == '/api/ping':
                return self.send_json({'wc': 1, 'engine': 'python', 'render': RENDER['state'] in ('starting', 'ready')})
            if u.path in ('/api/fetch', '/api/render'):
                if u.path == '/api/render': text, final = render(one('url')); ctype = 'text/html'
                else: text, final, ctype = fetch(one('url'))
                if not re.search(r'text/|xml|json', ctype, re.I):
                    return self.send_json({'error': 'tipo de arquivo não suportado'}, 415)
                body = text.encode('utf-8')
                self.send_response(200); self.send_header('Content-Type', 'text/plain; charset=utf-8'); self.send_header('X-Final-URL', urllib.parse.quote(final, safe=':/?&=%#@+,;~'))
                self.send_header('Access-Control-Expose-Headers', 'X-Final-URL'); self.send_header('Cache-Control', 'no-store'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
            if u.path == '/api/search':
                return self.send_json({'results': search(one('q'))})
            if u.path == '/api/recommend':
                sites, cats = recommend([h for h in one('hist').split(',') if h], one('cat') or None, int(one('n', '12')))
                return self.send_json({'sites': sites, 'cats': cats})
            return self.send_json({'error': 'rota desconhecida'}, 404)
        except urllib.error.HTTPError as e:
            self.send_json({'error': f'o site respondeu {e.code}'}, 502)
        except Exception as e:
            self.send_json({'error': str(e) or e.__class__.__name__}, 502)

    def log_message(self, fmt, *args):
        if '/api/' in (args[0] if args else ''): sys.stderr.write('[WorldConnect1] ' + fmt % args + '\n')


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    if HAVE_PW: threading.Thread(target=_worker, daemon=True).start()
    else: print('Dica: pip install playwright && playwright install chromium  → ativa o JavaScript dos sites no WorldConnect1')
    srv = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print(f'V_system_26 rodando em http://localhost:{port}  (Ctrl+C para parar)')
    try: srv.serve_forever()
    except KeyboardInterrupt: print('\nAté mais!')
