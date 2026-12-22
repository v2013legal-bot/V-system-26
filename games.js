// 30 minijogos para a pasta games+. Cada jogo desenha numa área local de 480x310.
// Interface: init(), update(dt), draw(), down(x,y), up(x,y), key(k). g.px/g.py = ponteiro, g.held = teclas seguradas.
const W = 480, H = 310;
let c = null, beep = () => {};
export const setCtx = (x) => { c = x; };
export const setBeep = (f) => { beep = f; };
const R = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const CIR = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); c.fill(); };
const T = (s, x, y, f = '#fff', sz = 12, al = 'left') => { c.font = 'bold ' + sz + 'px monospace'; c.fillStyle = f; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); c.textAlign = 'left'; };
const LN = (pts, col, w = 2) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b)), pick = (a) => a[ri(0, a.length)];
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const AR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const dirTo = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
const inR = (x, y, a, b, w, h) => x >= a && x < a + w && y >= b && y < b + h;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const btnD = (x, y, w, h, label, col = '#35363c', tc = '#fff') => { R(x, y, w, h, col); c.strokeStyle = '#888'; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, w - 1, h - 1); T(label, x + w / 2, y + h / 2, tc, 12, 'center'); };

/* 1 ─ Snake */
const snake = (g) => {
  g.init = () => { g.b = [{ x: 12, y: 7 }, { x: 11, y: 7 }, { x: 10, y: 7 }]; g.d = { x: 1, y: 0 }; g.nd = g.d; g.t = 0; g.score = 0; g.over = false; g.f = g.food(); };
  g.food = () => { let p; do p = { x: ri(0, 24), y: ri(0, 15) }; while (g.b.some((s) => s.x === p.x && s.y === p.y)); return p; };
  g.set = (x, y) => { if (x !== -g.d.x || y !== -g.d.y) g.nd = { x, y }; };
  g.update = (dt) => { g.t += dt; while (g.t > .11 && !g.over) { g.t -= .11; g.d = g.nd; const h = { x: g.b[0].x + g.d.x, y: g.b[0].y + g.d.y }; if (h.x < 0 || h.y < 0 || h.x >= 24 || h.y >= 15 || g.b.some((s) => s.x === h.x && s.y === h.y)) { g.over = true; g.msg = 'BATEU!'; return; } g.b.unshift(h); if (h.x === g.f.x && h.y === g.f.y) { g.score++; beep(700, .05); g.f = g.food(); } else g.b.pop(); } };
  g.down = (x, y) => { const [dx, dy] = dirTo(x - (g.b[0].x * 20 + 10), y - (g.b[0].y * 20 + 10)); g.set(dx, dy); };
  g.key = (k) => { const m = AR[k]; if (m) g.set(m[0], m[1]); };
  g.draw = () => { R(0, 0, W, H, '#10261a'); for (let i = 0; i < 24; i++) for (let j = 0; j < 15; j++) if ((i + j) % 2) R(i * 20, j * 20, 20, 20, '#12301f'); CIR(g.f.x * 20 + 10, g.f.y * 20 + 10, 7, '#ff5252'); g.b.forEach((s, i) => R(s.x * 20 + 1, s.y * 20 + 1, 18, 18, i ? '#66bb6a' : '#c6ff00')); };
};

/* 2 ─ Pong */
const pong = (g) => {
  g.init = () => { g.score = 0; g.miss = 0; g.over = false; g.y = H / 2; g.ay = H / 2; g.reset(1); };
  g.reset = (d) => { g.bx = W / 2; g.by = H / 2; const a = rnd(-.5, .5); g.vx = Math.cos(a) * 230 * d; g.vy = Math.sin(a) * 230; };
  g.update = (dt) => {
    if (g.held.has('ArrowUp')) g.py -= 300 * dt; if (g.held.has('ArrowDown')) g.py += 300 * dt; g.py = cl(g.py, 0, H);
    g.y += (cl(g.py, 30, H - 30) - g.y) * Math.min(1, dt * 14); g.ay += cl(g.by - g.ay, -140 * dt, 140 * dt);
    g.bx += g.vx * dt; g.by += g.vy * dt; if (g.by < 6 || g.by > H - 6) { g.vy = -g.vy; g.by = cl(g.by, 6, H - 6); }
    if (g.vx < 0 && g.bx < 34 && g.bx > 14 && Math.abs(g.by - g.y) < 36) { g.vx = -g.vx * 1.06; g.vy += (g.by - g.y) * 4; g.bx = 34; beep(400, .04); }
    if (g.vx > 0 && g.bx > W - 34 && g.bx < W - 14 && Math.abs(g.by - g.ay) < 36) { g.vx = -g.vx * 1.04; g.vy += (g.by - g.ay) * 3; g.bx = W - 34; beep(330, .04); }
    if (g.bx < 0) { g.miss++; beep(120, .2); if (g.miss >= 5) { g.over = true; g.msg = 'A MÁQUINA GANHOU'; } else g.reset(1); }
    if (g.bx > W) { g.score++; beep(800, .1); g.reset(-1); }
  };
  g.draw = () => { R(0, 0, W, H, '#0b0e16'); for (let y = 0; y < H; y += 20) R(W / 2 - 1, y, 2, 10, '#333'); R(20, g.y - 30, 10, 60, '#e8ebf2'); R(W - 30, g.ay - 30, 10, 60, '#e8ebf2'); CIR(g.bx, g.by, 6, '#fff'); T('Falhas: ' + g.miss + '/5', W - 10, 14, '#888', 11, 'right'); };
};

/* 3 ─ Breakout */
const breakout = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.lives = 3; g.pw = 70; g.bricks = []; for (let r = 0; r < 5; r++) for (let i = 0; i < 10; i++) g.bricks.push({ x: i * 48 + 2, y: 30 + r * 18, w: 44, h: 14, c: ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5'][r], a: true }); g.launch(); };
  g.launch = () => { g.stuck = true; g.vx = 0; g.vy = 0; };
  g.update = (dt) => {
    if (g.held.has('ArrowLeft')) g.px -= 320 * dt; if (g.held.has('ArrowRight')) g.px += 320 * dt; g.px = cl(g.px, g.pw / 2, W - g.pw / 2);
    if (g.stuck) { g.bx = g.px; g.by = 272; return; }
    g.bx += g.vx * dt; g.by += g.vy * dt;
    if (g.bx < 5) { g.bx = 5; g.vx = Math.abs(g.vx); } if (g.bx > W - 5) { g.bx = W - 5; g.vx = -Math.abs(g.vx); } if (g.by < 5) { g.by = 5; g.vy = Math.abs(g.vy); }
    if (g.vy > 0 && g.by > 275 && g.by < 290 && Math.abs(g.bx - g.px) < g.pw / 2 + 5) { const k = (g.bx - g.px) / (g.pw / 2), sp = Math.min(430, Math.hypot(g.vx, g.vy) * 1.02); g.vx = k * sp * .8; g.vy = -Math.sqrt(Math.max(1, sp * sp - g.vx * g.vx)); g.by = 275; beep(300, .04); }
    for (const b of g.bricks) if (b.a && g.bx > b.x - 5 && g.bx < b.x + b.w + 5 && g.by > b.y - 5 && g.by < b.y + b.h + 5) { b.a = false; g.score += 10; beep(500 + g.score, .04); const ox = Math.min(g.bx - b.x + 5, b.x + b.w - g.bx + 5), oy = Math.min(g.by - b.y + 5, b.y + b.h - g.by + 5); if (ox < oy) g.vx = -g.vx; else g.vy = -g.vy; break; }
    if (!g.bricks.some((b) => b.a)) { g.msg = 'VOCÊ VENCEU!'; g.over = true; }
    if (g.by > H) { g.lives--; beep(120, .2); if (g.lives <= 0) { g.msg = 'FIM DE JOGO'; g.over = true; } else g.launch(); }
  };
  g.down = () => { if (g.stuck) { g.stuck = false; g.vx = rnd(-90, 90); g.vy = -270; } };
  g.key = (k) => { if (k === ' ' || k === 'ArrowUp') g.down(); };
  g.draw = () => { R(0, 0, W, H, '#10131c'); g.bricks.forEach((b) => b.a && R(b.x, b.y, b.w, b.h, b.c)); R(g.px - g.pw / 2, 280, g.pw, 8, '#e8ebf2'); CIR(g.bx || g.px, g.by || 272, 5, '#fff'); T('Vidas: ' + g.lives, W - 10, 14, '#888', 11, 'right'); if (g.stuck) T('toque para lançar', W / 2, 200, '#aaa', 12, 'center'); };
};

/* 4 ─ Flappy */
const flappy = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.y = 150; g.vy = 0; g.pipes = []; g.t = 0; g.go = false; };
  g.flap = () => { g.go = true; g.vy = -250; beep(600, .04); };
  g.down = () => g.flap(); g.key = (k) => { if (k === ' ' || k === 'ArrowUp' || k === 'w') g.flap(); };
  g.update = (dt) => {
    if (!g.go) return; g.vy += 800 * dt; g.y += g.vy * dt; g.t -= dt; if (g.t <= 0) { g.t = 1.5; g.pipes.push({ x: W, gap: ri(40, H - 135), s: false }); }
    for (const p of g.pipes) { p.x -= 140 * dt; if (110 > p.x && 90 < p.x + 50 && (g.y - 10 < p.gap || g.y + 10 > p.gap + 95)) g.over = true; if (!p.s && p.x + 50 < 100) { p.s = true; g.score++; beep(900, .05); } }
    g.pipes = g.pipes.filter((p) => p.x > -60); if (g.y > H || g.y < -10) g.over = true; if (g.over) g.msg = 'CAIU!';
  };
  g.draw = () => { R(0, 0, W, H, '#6ec6ff'); g.pipes.forEach((p) => { R(p.x, 0, 50, p.gap, '#43a047'); R(p.x, p.gap + 95, 50, H, '#43a047'); R(p.x - 3, p.gap - 12, 56, 12, '#2e7d32'); R(p.x - 3, p.gap + 95, 56, 12, '#2e7d32'); }); CIR(100, g.y, 10, '#ffd54f'); CIR(104, g.y - 3, 3, '#000'); R(106, g.y + 1, 9, 4, '#ff7043'); if (!g.go) T('toque para voar', W / 2, 220, '#fff', 14, 'center'); };
};

/* 5 ─ Dino */
const dino = (g) => {
  const GR = 250;
  g.init = () => { g.y = 0; g.vy = 0; g.obs = []; g.t = 1; g.sp = 240; g.d = 0; g.score = 0; g.over = false; };
  g.jump = () => { if (g.y === 0) { g.vy = 540; beep(500, .05); } };
  g.down = () => g.jump(); g.key = (k) => { if (k === ' ' || k === 'ArrowUp' || k === 'w') g.jump(); };
  g.update = (dt) => {
    g.vy -= 1800 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (g.y === 0 && g.vy < 0) g.vy = 0; g.d += g.sp * dt; g.score = Math.floor(g.d / 10); g.sp = 240 + g.score * .5;
    g.t -= dt; if (g.t < 0) { g.t = rnd(.8, 1.6) * 240 / g.sp + .3; g.obs.push({ x: W + 10, w: ri(14, 30), h: ri(28, 52) }); }
    g.obs.forEach((o) => (o.x -= g.sp * dt)); g.obs = g.obs.filter((o) => o.x > -40);
    if (g.obs.some((o) => ov({ x: 64, y: GR - g.y - 30, w: 18, h: 30 }, { x: o.x, y: GR - o.h, w: o.w, h: o.h }))) { g.over = true; g.msg = 'ESBARROU!'; }
  };
  g.draw = () => { R(0, 0, W, H, '#f4f1ea'); R(0, GR, W, 2, '#555'); g.obs.forEach((o) => { R(o.x, GR - o.h, o.w, o.h, '#2e7d32'); R(o.x - 5, GR - o.h + 10, 6, 4, '#2e7d32'); }); const y = GR - g.y - 32; R(60, y + 4, 24, 28, '#444'); R(72, y, 18, 12, '#444'); R(80, y + 3, 3, 3, '#fff'); R(60, y + 30, 6, 4 - (Math.floor(g.d / 8) % 2 ? 0 : 2), '#444'); if (!g.score) T('toque ou espaço para pular', W / 2, 120, '#666', 12, 'center'); };
};

/* 6 ─ Invasores */
const invaders = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.lives = 3; g.wave = 1; g.ft = 0; g.et = 1; g.spawn(); };
  g.spawn = () => { g.al = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) g.al.push({ x: 70 + i * 44, y: 36 + r * 28, r }); g.dir = 1; g.bul = []; g.eb = []; };
  g.update = (dt) => {
    if (g.held.has('ArrowLeft')) g.px -= 260 * dt; if (g.held.has('ArrowRight')) g.px += 260 * dt; g.px = cl(g.px, 16, W - 16);
    g.ft -= dt; if (g.ft <= 0) { g.ft = .4; g.bul.push({ x: g.px, y: 268 }); beep(900, .03); }
    g.bul.forEach((b) => (b.y -= 380 * dt)); g.bul = g.bul.filter((b) => b.y > -10);
    const sp = 28 + g.wave * 8 + (32 - g.al.length) * 2.2; let mn = 1e9, mx = -1e9; g.al.forEach((a) => { a.x += g.dir * sp * dt; mn = Math.min(mn, a.x); mx = Math.max(mx, a.x); });
    if (mx > W - 20 || mn < 20) { g.dir = -g.dir; g.al.forEach((a) => { a.x += g.dir * 4; a.y += 10; }); }
    for (const b of g.bul) for (const a of g.al) if (!a.dead && !b.dead && Math.abs(b.x - a.x) < 12 && Math.abs(b.y - a.y) < 9) { a.dead = b.dead = true; g.score += 10; beep(200, .04); }
    g.al = g.al.filter((a) => !a.dead); g.bul = g.bul.filter((b) => !b.dead);
    g.et -= dt; if (g.et <= 0 && g.al.length) { g.et = rnd(.5, 1.2) / (1 + g.wave * .2); const a = pick(g.al); g.eb.push({ x: a.x, y: a.y + 8 }); }
    g.eb.forEach((b) => (b.y += 170 * dt)); for (const b of g.eb) if (b.y > 270 && b.y < 292 && Math.abs(b.x - g.px) < 16) { b.y = 999; g.lives--; beep(120, .2); }
    g.eb = g.eb.filter((b) => b.y < H);
    if (g.lives <= 0 || g.al.some((a) => a.y > 250)) { g.over = true; g.msg = 'INVASÃO!'; }
    if (!g.al.length && !g.over) { g.wave++; g.score += 50; g.spawn(); }
  };
  g.draw = () => { R(0, 0, W, H, '#05060d'); g.al.forEach((a) => { const col = ['#e53935', '#fb8c00', '#66bb6a', '#42a5f5'][a.r]; R(a.x - 11, a.y - 7, 22, 14, col); R(a.x - 6, a.y - 3, 4, 4, '#000'); R(a.x + 2, a.y - 3, 4, 4, '#000'); R(a.x - 11, a.y + 7, 4, 3, col); R(a.x + 7, a.y + 7, 4, 3, col); }); g.bul.forEach((b) => R(b.x - 1, b.y - 6, 3, 10, '#fff')); g.eb.forEach((b) => R(b.x - 1, b.y - 5, 3, 10, '#ff5252')); R(g.px - 14, 278, 28, 10, '#80deea'); R(g.px - 3, 270, 6, 10, '#80deea'); T('Vidas: ' + g.lives + '  Onda ' + g.wave, W - 10, 14, '#888', 11, 'right'); };
};

/* 7 ─ Meteoros */
const meteoros = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.t = 0; g.sc = 0; g.rocks = []; g.coins = []; g.st = 0; };
  g.update = (dt) => {
    if (g.held.has('ArrowLeft')) g.px -= 300 * dt; if (g.held.has('ArrowRight')) g.px += 300 * dt; g.px = cl(g.px, 14, W - 14);
    g.t += dt; g.sc += dt * 5; g.score = Math.floor(g.sc); g.st -= dt; if (g.st <= 0) { g.st = Math.max(.2, .65 - g.t * .01); g.rocks.push({ x: rnd(10, W - 10), y: -25, r: rnd(10, 24), v: rnd(130, 220) + g.t * 4 }); if (Math.random() < .25) g.coins.push({ x: rnd(10, W - 10), y: -10, v: 150 }); }
    g.rocks.forEach((r) => { r.y += r.v * dt; if (Math.hypot(r.x - g.px, r.y - 285) < r.r + 10) { g.over = true; g.msg = 'BOOM!'; beep(90, .4); } }); g.rocks = g.rocks.filter((r) => r.y < H + 30);
    g.coins.forEach((k) => { k.y += k.v * dt; if (Math.hypot(k.x - g.px, k.y - 285) < 18) { k.y = 999; g.sc += 10; beep(1000, .05); } }); g.coins = g.coins.filter((k) => k.y < H + 10);
  };
  g.draw = () => { R(0, 0, W, H, '#0a0820'); for (let i = 0; i < 30; i++) R((i * 97) % W, (i * 53 + g.t * 40) % H, 2, 2, '#667'); g.rocks.forEach((r) => { CIR(r.x, r.y, r.r, '#8d6e63'); CIR(r.x - r.r / 3, r.y - r.r / 3, r.r / 4, '#6d4c41'); }); g.coins.forEach((k) => { CIR(k.x, k.y, 7, '#ffd54f'); CIR(k.x, k.y, 3, '#ffb300'); }); c.fillStyle = '#80deea'; c.beginPath(); c.moveTo(g.px, 272); c.lineTo(g.px + 12, 296); c.lineTo(g.px - 12, 296); c.fill(); };
};

/* 8 ─ Tetris */
const tetris = (g) => {
  const TP = [[[1, 1, 1, 1]], [[1, 1], [1, 1]], [[0, 1, 0], [1, 1, 1]], [[1, 0, 0], [1, 1, 1]], [[0, 0, 1], [1, 1, 1]], [[0, 1, 1], [1, 1, 0]], [[1, 1, 0], [0, 1, 1]]];
  const TC = ['#00bcd4', '#fdd835', '#ab47bc', '#1e88e5', '#fb8c00', '#43a047', '#e53935'];
  const rot = (m) => m[0].map((_, i) => m.map((r) => r[i]).reverse());
  const ok = (m, x, y) => m.every((r, j) => r.every((v, i) => !v || (x + i >= 0 && x + i < 10 && y + j < 15 && (y + j < 0 || !g.b[y + j][x + i]))));
  g.init = () => { g.b = Array.from({ length: 15 }, () => Array(10).fill(0)); g.score = 0; g.over = false; g.lines = 0; g.t = 0; g.nx = ri(0, 7); g.spawn(); };
  g.spawn = () => { g.k = g.nx; g.nx = ri(0, 7); g.m = TP[g.k]; g.x = Math.floor((10 - g.m[0].length) / 2); g.y = 0; if (!ok(g.m, g.x, g.y)) { g.over = true; g.msg = 'FIM DE JOGO'; } };
  g.mv = (dx) => { if (ok(g.m, g.x + dx, g.y)) g.x += dx; };
  g.rt = () => { const m = rot(g.m); for (const o of [0, -1, 1, -2, 2]) if (ok(m, g.x + o, g.y)) { g.m = m; g.x += o; return; } };
  g.drop = () => { if (ok(g.m, g.x, g.y + 1)) { g.y++; return true; } g.lock(); return false; };
  g.lock = () => { g.m.forEach((r, j) => r.forEach((v, i) => { if (v && g.y + j >= 0) g.b[g.y + j][g.x + i] = g.k + 1; })); let n = 0; g.b = g.b.filter((r) => r.some((v) => !v) || (n++, false)); while (g.b.length < 15) g.b.unshift(Array(10).fill(0)); g.score += [0, 100, 300, 500, 800][n]; g.lines += n; beep(n ? 700 : 200, .05); g.spawn(); };
  g.update = (dt) => { g.t += dt; if (g.t > Math.max(.08, .55 - g.lines * .02)) { g.t = 0; g.drop(); } };
  g.key = (k) => { if (k === 'ArrowLeft') g.mv(-1); else if (k === 'ArrowRight') g.mv(1); else if (k === 'ArrowUp') g.rt(); else if (k === 'ArrowDown') g.drop(); else if (k === ' ') { let n = 0; while (g.drop() && n++ < 20); } };
  g.down = (x, y) => { if (x < 140) g.mv(-1); else if (x > 340) g.mv(1); else if (y < 170) g.rt(); else g.drop(); };
  g.draw = () => {
    R(0, 0, W, H, '#0d0f16'); R(140, 5, 200, 300, '#161a26');
    g.b.forEach((r, j) => r.forEach((v, i) => v && R(141 + i * 20, 6 + j * 20, 18, 18, TC[v - 1])));
    g.m.forEach((r, j) => r.forEach((v, i) => v && R(141 + (g.x + i) * 20, 6 + (g.y + j) * 20, 18, 18, TC[g.k])));
    T('PRÓXIMA', 405, 40, '#999', 11, 'center'); TP[g.nx].forEach((r, j) => r.forEach((v, i) => v && R(385 + i * 14, 55 + j * 14, 12, 12, TC[g.nx])));
    T('Linhas ' + g.lines, 405, 140, '#999', 11, 'center'); T('◄ toque ►  girar ▲  descer ▼', 70, 290, '#667', 9, 'center');
  };
};

/* 9 ─ 2048 */
const g2048 = (g) => {
  const slide = (r) => { const a = r.filter((v) => v); let s = 0; for (let i = 0; i < a.length - 1; i++) if (a[i] === a[i + 1]) { a[i] *= 2; s += a[i]; a.splice(i + 1, 1); } while (a.length < 4) a.push(0); return [a, s]; };
  const COL = { 2: '#eee4da', 4: '#ede0c8', 8: '#f2b179', 16: '#f59563', 32: '#f67c5f', 64: '#f65e3b', 128: '#edcf72', 256: '#edcc61', 512: '#edc850', 1024: '#edc53f', 2048: '#edc22e' };
  g.init = () => { g.t = Array.from({ length: 4 }, () => [0, 0, 0, 0]); g.score = 0; g.over = false; g.add(); g.add(); };
  g.add = () => { const e = []; g.t.forEach((r, y) => r.forEach((v, x) => !v && e.push([x, y]))); if (e.length) { const [x, y] = pick(e); g.t[y][x] = Math.random() < .9 ? 2 : 4; } };
  g.can = () => g.t.some((r, y) => r.some((v, x) => !v || (x < 3 && v === r[x + 1]) || (y < 3 && v === g.t[y + 1][x])));
  g.mv = (dx, dy) => {
    let moved = false;
    for (let i = 0; i < 4; i++) { const cells = [0, 1, 2, 3].map((j) => (dx ? [dx > 0 ? 3 - j : j, i] : [i, dy > 0 ? 3 - j : j])); const [res, s] = slide(cells.map(([x, y]) => g.t[y][x])); g.score += s; res.forEach((v, j) => { const [x, y] = cells[j]; if (g.t[y][x] !== v) { moved = true; g.t[y][x] = v; } }); }
    if (moved) { beep(400, .03); g.add(); if (!g.can()) { g.over = true; g.msg = 'SEM MOVIMENTOS'; } }
  };
  g.key = (k) => { const m = AR[k]; if (m) g.mv(m[0], m[1]); };
  g.down = (x, y) => { g.sx = x; g.sy = y; };
  g.up = (x, y) => { const dx = x - g.sx, dy = y - g.sy; if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) { const [a, b] = dirTo(dx, dy); g.mv(a, b); } };
  g.update = () => {};
  g.draw = () => { R(0, 0, W, H, '#faf8ef'); R(100, 15, 280, 280, '#bbada0'); g.t.forEach((r, y) => r.forEach((v, x) => { R(106 + x * 69, 21 + y * 69, 63, 63, v ? COL[v] || '#3c3a32' : '#cdc1b4'); if (v) T(v, 137 + x * 69, 53 + y * 69, v > 4 ? '#fff' : '#776e65', v > 512 ? 16 : 22, 'center'); })); T('deslize ou use as setas', 15, 150, '#a99', 9); };
};

/* 10 ─ Memória */
const memoria = (g) => {
  const S = ['★', '●', '▲', '■', '♥', '♦', '♣', '♠'], SC = ['#fdd835', '#42a5f5', '#66bb6a', '#ef5350', '#ec407a', '#26c6da', '#ab47bc', '#ffa726'];
  g.init = () => { g.cards = shuffle([...Array(16).keys()].map((i) => i % 8)); g.fl = []; g.done = new Set(); g.lock = 0; g.moves = 0; g.score = 0; g.over = false; };
  g.down = (x, y) => {
    if (g.lock > 0) return; const i = Math.floor((x - 40) / 100) + 4 * Math.floor((y - 12) / 72); if (!inR(x, y, 40, 12, 400, 288) || g.done.has(i) || g.fl.includes(i)) return;
    g.fl.push(i); beep(500, .04);
    if (g.fl.length === 2) { g.moves++; if (g.cards[g.fl[0]] === g.cards[g.fl[1]]) { g.fl.forEach((k) => g.done.add(k)); g.fl = []; g.score += 10; beep(900, .1); if (g.done.size === 16) { g.over = true; g.msg = 'PAR PERFEITO! ' + g.moves + ' jogadas'; } } else g.lock = .8; }
  };
  g.update = (dt) => { if (g.lock > 0) { g.lock -= dt; if (g.lock <= 0) g.fl = []; } };
  g.draw = () => { R(0, 0, W, H, '#1b2033'); g.cards.forEach((v, i) => { const x = 40 + (i % 4) * 100 + 4, y = 12 + Math.floor(i / 4) * 72 + 4, up = g.fl.includes(i) || g.done.has(i); R(x, y, 92, 64, up ? '#eceff4' : '#3949ab'); if (up) T(S[v], x + 46, y + 34, SC[v], 34, 'center'); else T('?', x + 46, y + 34, '#9fa8da', 24, 'center'); }); T('Jogadas: ' + g.moves, W - 8, 300, '#889', 10, 'right'); };
};

/* 11 ─ Jogo da Velha */
const velha = (g) => {
  const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]], win = (b, p) => L.some((l) => l.every((i) => b[i] === p));
  g.nohud = true;
  g.init = () => { g.b = Array(9).fill(0); g.over = false; };
  g.fin = () => { if (win(g.b, 1)) { g.over = true; g.msg = 'VOCÊ VENCEU!'; } else if (win(g.b, 2)) { g.over = true; g.msg = 'A MÁQUINA VENCEU'; } else if (g.b.every((v) => v)) { g.over = true; g.msg = 'DEU VELHA!'; } return g.over; };
  g.ai = () => { const e = [...g.b.keys()].filter((i) => !g.b[i]); let m = null; for (const p of [2, 1]) for (const i of e) { g.b[i] = p; if (win(g.b, p) && m == null) m = i; g.b[i] = 0; } if (m == null) m = !g.b[4] ? 4 : pick(e); return m; };
  g.down = (x, y) => { const i = Math.floor((x - 105) / 90) + 3 * Math.floor((y - 20) / 90); if (!inR(x, y, 105, 20, 270, 270) || g.b[i]) return; g.b[i] = 1; beep(600, .05); if (!g.fin()) { g.b[g.ai()] = 2; beep(400, .05); g.fin(); } };
  g.update = () => {};
  g.draw = () => { R(0, 0, W, H, '#14202b'); [195, 285].forEach((x) => R(x - 2, 25, 4, 260, '#789')); [110, 200].forEach((y) => R(110, y - 2, 260, 4, '#789')); g.b.forEach((v, i) => { const cx = 150 + (i % 3) * 90, cy = 65 + Math.floor(i / 3) * 90; if (v === 1) { LN([[cx - 25, cy - 25], [cx + 25, cy + 25]], '#ef5350', 6); LN([[cx + 25, cy - 25], [cx - 25, cy + 25]], '#ef5350', 6); } if (v === 2) { c.strokeStyle = '#42a5f5'; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, 26, 0, 7); c.stroke(); } }); };
};

/* 12 ─ Campo Minado */
const minas = (g) => {
  const C = 16, Rw = 9, N = 20;
  g.nohud = true;
  g.init = () => { g.m = Array.from({ length: Rw }, () => Array(C).fill(0)); g.r = Array.from({ length: Rw }, () => Array(C).fill(0)); g.f = Array.from({ length: Rw }, () => Array(C).fill(0)); g.first = true; g.flag = false; g.over = false; g.lost = false; };
  g.cnt = (x, y) => { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) n += (g.m[y + j] || [])[x + i] || 0; return n; };
  g.place = (sx, sy) => { let n = 0; while (n < N) { const x = ri(0, C), y = ri(0, Rw); if (!g.m[y][x] && (Math.abs(x - sx) > 1 || Math.abs(y - sy) > 1)) { g.m[y][x] = 1; n++; } } };
  g.reveal = (x, y) => {
    if (g.first) { g.place(x, y); g.first = false; } const st = [[x, y]];
    while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= C || b >= Rw || g.r[b][a] || g.f[b][a]) continue; g.r[b][a] = 1; if (g.m[b][a]) { g.over = g.lost = true; g.msg = 'BOOM!'; beep(90, .4); return; } if (!g.cnt(a, b)) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) st.push([a + i, b + j]); }
    if (g.r.flat().filter(Boolean).length === C * Rw - N) { g.over = true; g.msg = 'CAMPO LIMPO!'; beep(900, .2); }
  };
  g.down = (x, y) => { if (y >= 270) { if (x > 330) g.flag = !g.flag; return; } const a = Math.floor(x / 30), b = Math.floor(y / 30); if (g.r[b][a]) return; if (g.flag) g.f[b][a] ^= 1; else g.reveal(a, b); beep(500, .03); };
  g.key = (k) => { if (k === 'f') g.flag = !g.flag; };
  g.update = () => {};
  g.draw = () => {
    const NC = ['', '#42a5f5', '#66bb6a', '#ef5350', '#7e57c2', '#8d6e63', '#26c6da', '#fff', '#999'];
    R(0, 0, W, H, '#222'); for (let y = 0; y < Rw; y++) for (let x = 0; x < C; x++) { const rv = g.r[y][x]; R(x * 30 + 1, y * 30 + 1, 28, 28, rv ? '#cfd3da' : '#5c6bc0'); if (rv && g.m[y][x]) CIR(x * 30 + 15, y * 30 + 15, 8, '#111'); else if (rv && g.cnt(x, y)) T(g.cnt(x, y), x * 30 + 15, y * 30 + 16, NC[g.cnt(x, y)], 16, 'center'); if (g.f[y][x] && !rv) T('⚑', x * 30 + 15, y * 30 + 16, '#ffeb3b', 16, 'center'); if (g.lost && g.m[y][x] && !rv) CIR(x * 30 + 15, y * 30 + 15, 6, '#111'); }
    btnD(335, 276, 140, 28, g.flag ? '⚑ MODO BANDEIRA' : '⛏ MODO ESCAVAR', g.flag ? '#8d6e00' : '#35363c'); T('Minas: ' + N + '   (tecla F alterna)', 10, 290, '#999', 11);
  };
};

/* 13 ─ Toupeira */
const toupeira = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.left = 30; g.m = Array(9).fill(0); g.sp = 0; };
  g.update = (dt) => { g.left -= dt; if (g.left <= 0) { g.over = true; g.msg = 'TEMPO!'; return; } g.sp -= dt; if (g.sp <= 0) { g.sp = rnd(.3, .75); const i = ri(0, 9); if (!g.m[i]) g.m[i] = rnd(.7, 1.2); } g.m = g.m.map((v) => Math.max(0, v - dt)); };
  g.pos = (i) => [100 + (i % 3) * 140, 80 + Math.floor(i / 3) * 90];
  g.down = (x, y) => { for (let i = 0; i < 9; i++) { const [px, py] = g.pos(i); if (g.m[i] && Math.hypot(x - px, y - py + 10) < 38) { g.m[i] = 0; g.score++; beep(700, .06); return; } } beep(150, .05); };
  g.draw = () => { R(0, 0, W, H, '#4e8f3a'); for (let i = 0; i < 9; i++) { const [px, py] = g.pos(i); c.fillStyle = '#2b1d12'; c.beginPath(); c.ellipse(px, py + 18, 42, 14, 0, 0, 7); c.fill(); if (g.m[i]) { CIR(px, py - 6, 28, '#8d6e63'); CIR(px - 9, py - 12, 4, '#000'); CIR(px + 9, py - 12, 4, '#000'); CIR(px, py - 1, 6, '#e57373'); R(px - 40, py + 14, 80, 12, '#4e8f3a'); c.fillStyle = '#2b1d12'; c.beginPath(); c.ellipse(px, py + 20, 42, 8, 0, 0, Math.PI); c.fill(); } } T('Tempo: ' + Math.ceil(g.left), W - 8, 14, '#fff', 12, 'right'); };
};

/* 14 ─ Simon */
const simon = (g) => {
  const COL = ['#43a047', '#e53935', '#fdd835', '#1e88e5'], F = [330, 262, 392, 196];
  g.init = () => { g.seq = []; g.score = 0; g.over = false; g.lit = -1; g.pl = 0; g.next(); };
  g.next = () => { g.seq.push(ri(0, 4)); g.ph = 'show'; g.si = 0; g.t = .8; g.lit = -1; g.inp = 0; };
  g.update = (dt) => {
    if (g.ph === 'show') { g.t -= dt; if (g.t <= 0) { if (g.lit >= 0) { g.lit = -1; g.si++; g.t = .25; } else if (g.si < g.seq.length) { g.lit = g.seq[g.si]; beep(F[g.lit], .35); g.t = .45; } else { g.ph = 'in'; g.inp = 0; } } }
    else if (g.pl > 0) { g.pl -= dt; if (g.pl <= 0) g.lit = -1; }
  };
  g.down = (x, y) => { if (g.ph !== 'in') return; const p = (x > 240 ? 1 : 0) + (y > 155 ? 2 : 0), map = [0, 1, 3, 2][p]; g.lit = map; g.pl = .2; beep(F[map], .25); if (map === g.seq[g.inp]) { g.inp++; if (g.inp === g.seq.length) { g.score++; g.next(); } } else { g.over = true; g.msg = 'ERROU A SEQUÊNCIA'; } };
  g.draw = () => { R(0, 0, W, H, '#111'); [[0, 0, 0], [1, 240, 0], [2, 0, 155], [3, 240, 155]].forEach(([i, x, y]) => { /* quadrantes: 0 sup-esq, 1 sup-dir, 2 inf-esq(amarelo), 3 inf-dir */ const id = [0, 1, 3, 2][(x ? 1 : 0) + (y ? 2 : 0)]; R(x + 4, y + 4, 232, 147, COL[id]); if (g.lit === id) R(x + 4, y + 4, 232, 147, 'rgba(255,255,255,.55)'); else R(x + 4, y + 4, 232, 147, 'rgba(0,0,0,.35)'); }); T(g.ph === 'show' ? 'OBSERVE...' : 'SUA VEZ', W / 2, H / 2, '#fff', 16, 'center'); };
};

/* 15 ─ Ligue 4 */
const ligue4 = (g) => {
  const win = (b, p) => { for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { let n = 0; for (let k = 0; k < 4; k++) if ((b[y + dy * k] || [])[x + dx * k] === p) n++; if (n === 4) return true; } return false; };
  const drop = (b, col, p) => { for (let y = 5; y >= 0; y--) if (!b[y][col]) { b[y][col] = p; return y; } return -1; };
  g.nohud = true;
  g.init = () => { g.b = Array.from({ length: 6 }, () => Array(7).fill(0)); g.over = false; };
  g.fin = () => { if (win(g.b, 1)) { g.over = true; g.msg = 'VOCÊ VENCEU!'; } else if (win(g.b, 2)) { g.over = true; g.msg = 'A MÁQUINA VENCEU'; } else if (g.b[0].every((v) => v)) { g.over = true; g.msg = 'EMPATE'; } return g.over; };
  g.ai = () => { const cols = [0, 1, 2, 3, 4, 5, 6].filter((x) => !g.b[0][x]); for (const p of [2, 1]) for (const x of cols) { const b = g.b.map((r) => [...r]); drop(b, x, p); if (win(b, p)) return x; } return cols.sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3) + rnd(-1.5, 1.5))[0]; };
  g.down = (x) => { const col = Math.floor((x - 65) / 50); if (col < 0 || col > 6 || g.b[0][col]) return; drop(g.b, col, 1); beep(500, .05); if (!g.fin()) { drop(g.b, g.ai(), 2); beep(380, .05); g.fin(); } };
  g.update = () => {};
  g.draw = () => { R(0, 0, W, H, '#0d1b3a'); R(65, 5, 350, 300, '#1565c0'); g.b.forEach((r, y) => r.forEach((v, x) => CIR(90 + x * 50, 30 + y * 50, 20, v === 1 ? '#fdd835' : v === 2 ? '#e53935' : '#0d1b3a'))); };
};

/* 16 ─ Lights Out */
const lights = (g) => {
  g.nohud = true;
  g.init = () => { g.b = Array.from({ length: 5 }, () => Array(5).fill(0)); g.over = false; g.moves = 0; for (let i = 0; i < 12; i++) g.tg(ri(0, 5), ri(0, 5)); if (!g.b.flat().some(Boolean)) g.tg(2, 2); };
  g.tg = (x, y) => { [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { if (g.b[y + b] && g.b[y + b][x + a] !== undefined) g.b[y + b][x + a] ^= 1; }); };
  g.down = (x, y) => { const a = Math.floor((x - 100) / 56), b = Math.floor((y - 15) / 56); if (a < 0 || b < 0 || a > 4 || b > 4) return; g.tg(a, b); g.moves++; beep(500, .04); if (!g.b.flat().some(Boolean)) { g.over = true; g.msg = 'APAGOU TUDO em ' + g.moves; } };
  g.update = () => {};
  g.draw = () => { R(0, 0, W, H, '#10141e'); g.b.forEach((r, y) => r.forEach((v, x) => { R(102 + x * 56, 17 + y * 56, 52, 52, v ? '#ffd54f' : '#2a3042'); })); T('Jogadas: ' + g.moves, 380, 150, '#999', 11); T('Apague todas as luzes!', 380, 170, '#999', 10); };
};

/* 17 ─ Frutas */
const frutas = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.lives = 3; g.it = []; g.t = 0; };
  g.update = (dt) => {
    if (g.held.has('ArrowLeft')) g.px -= 320 * dt; if (g.held.has('ArrowRight')) g.px += 320 * dt; g.px = cl(g.px, 30, W - 30);
    g.t -= dt; if (g.t <= 0) { g.t = rnd(.4, .8); const b = Math.random() < .22; g.it.push({ x: rnd(15, W - 15), y: -10, b, c: pick(['#e53935', '#fdd835', '#fb8c00', '#8e24aa', '#66bb6a']), v: 120 + g.score * 3 }); }
    for (const i of g.it) { i.y += i.v * dt; if (i.y > 268 && i.y < 295 && Math.abs(i.x - g.px) < 34) { i.y = 999; if (i.b) { g.lives--; beep(110, .25); } else { g.score++; beep(800, .04); } } else if (i.y > H && !i.b && i.y < 900) { i.y = 999; g.lives--; } }
    g.it = g.it.filter((i) => i.y < 500); if (g.lives <= 0) { g.over = true; g.msg = 'SEM VIDAS!'; }
  };
  g.draw = () => { R(0, 0, W, H, '#bfe9ff'); R(0, 296, W, 14, '#7cb342'); g.it.forEach((i) => { if (i.b) { CIR(i.x, i.y, 11, '#111'); R(i.x - 1, i.y - 16, 3, 6, '#ff7043'); } else { CIR(i.x, i.y, 10, i.c); R(i.x - 1, i.y - 14, 3, 5, '#2e7d32'); } }); R(g.px - 30, 280, 60, 16, '#8d6e63'); R(g.px - 34, 276, 68, 6, '#a1887f'); T('Vidas: ' + g.lives, W - 8, 14, '#345', 12, 'right'); };
};

/* 18 ─ Sapo */
const sapo = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.fx = 8; g.fy = 9; g.lives = 3; g.lanes = []; for (let r = 1; r <= 8; r++) { const cars = []; for (let i = 0; i < 3; i++) cars.push({ x: i * 160 + rnd(0, 50), w: ri(34, 64), c: pick(['#e53935', '#fdd835', '#1e88e5', '#8e24aa', '#fb8c00']) }); g.lanes.push({ r, d: r % 2 ? 1 : -1, v: rnd(55, 105), cars }); } };
  g.hop = (dx, dy) => { g.fx = cl(g.fx + dx, 0, 15); g.fy = cl(g.fy + dy, 0, 9); beep(500, .03); if (g.fy === 0) { g.score++; g.fx = 8; g.fy = 9; g.lanes.forEach((l) => (l.v *= 1.1)); beep(900, .1); } };
  g.key = (k) => { const m = AR[k]; if (m) g.hop(m[0], m[1]); };
  g.down = (x, y) => { const [dx, dy] = dirTo(x - (g.fx * 30 + 15), y - (g.fy * 30 + 15)); g.hop(dx, dy); };
  g.update = (dt) => {
    for (const l of g.lanes) for (const k of l.cars) { k.x += l.d * l.v * dt; if (l.d > 0 && k.x > W) k.x = -k.w; if (l.d < 0 && k.x < -k.w) k.x = W; }
    const f = { x: g.fx * 30 + 5, y: g.fy * 30 + 5, w: 20, h: 20 };
    for (const l of g.lanes) if (l.r === g.fy) for (const k of l.cars) if (ov(f, { x: k.x, y: l.r * 30 + 5, w: k.w, h: 20 })) { g.lives--; beep(110, .25); g.fx = 8; g.fy = 9; if (g.lives <= 0) { g.over = true; g.msg = 'ATROPELADO!'; } return; }
  };
  g.draw = () => { R(0, 0, W, H, '#37474f'); R(0, 0, W, 30, '#66bb6a'); R(0, 270, W, 40, '#66bb6a'); for (let r = 1; r <= 8; r++) R(0, r * 30 + 14, W, 2, '#546e7a'); for (const l of g.lanes) for (const k of l.cars) { R(k.x, l.r * 30 + 5, k.w, 20, k.c); R(k.x + (l.d > 0 ? k.w - 12 : 4), l.r * 30 + 8, 8, 14, '#cfe8ff'); } R(g.fx * 30 + 5, g.fy * 30 + 5, 20, 20, '#2e7d32'); CIR(g.fx * 30 + 10, g.fy * 30 + 9, 3, '#fff'); CIR(g.fx * 30 + 20, g.fy * 30 + 9, 3, '#fff'); T('Vidas: ' + g.lives, W - 8, 14, '#fff', 11, 'right'); };
};

/* 19 ─ Pulo (Doodle) */
const pulo = (g) => {
  g.init = () => { g.score = 0; g.sc = 0; g.over = false; g.x = W / 2; g.y = 250; g.vy = -480; g.pl = [{ x: W / 2 - 30, y: 285, w: 60 }]; for (let y = 235; y > -20; y -= rnd(45, 70)) g.pl.push({ x: rnd(0, W - 60), y, w: 60 }); };
  g.update = (dt) => {
    if (g.held.has('ArrowLeft')) g.px -= 320 * dt; if (g.held.has('ArrowRight')) g.px += 320 * dt; g.px = cl(g.px, 0, W);
    g.x += (g.px - g.x) * Math.min(1, dt * 9); const oy = g.y; g.vy += 1000 * dt; g.y += g.vy * dt;
    if (g.vy > 0) for (const p of g.pl) if (g.x > p.x - 8 && g.x < p.x + p.w + 8 && oy + 12 <= p.y + 2 && g.y + 12 >= p.y) { g.vy = -540; g.y = p.y - 12; beep(520, .05); break; }
    if (g.y < 140) { const d = 140 - g.y; g.y = 140; g.pl.forEach((p) => (p.y += d)); g.sc += d; g.score = Math.floor(g.sc / 10); }
    g.pl = g.pl.filter((p) => p.y < H + 10); let top = Math.min(...g.pl.map((p) => p.y)); while (top > -10) { top -= rnd(45, Math.min(95, 60 + g.score * .05)); g.pl.push({ x: rnd(0, W - 60), y: top, w: 60 }); }
    if (g.y > H + 20) { g.over = true; g.msg = 'CAIU!'; }
  };
  g.draw = () => { R(0, 0, W, H, '#fff8e1'); g.pl.forEach((p) => R(p.x, p.y, p.w, 9, '#7cb342')); R(g.x - 10, g.y - 14, 20, 26, '#9ccc65'); CIR(g.x - 4, g.y - 6, 3, '#fff'); CIR(g.x + 4, g.y - 6, 3, '#fff'); CIR(g.x - 4, g.y - 6, 1.5, '#000'); CIR(g.x + 4, g.y - 6, 1.5, '#000'); };
};

/* 20 ─ Reflexo */
const reflexo = (g) => {
  g.nohud = true;
  g.init = () => { g.ms = []; g.over = false; g.begin(); };
  g.begin = () => { g.st = 'wait'; g.t = rnd(1.2, 3.5); };
  g.update = (dt) => { if (g.st === 'wait') { g.t -= dt; if (g.t <= 0) { g.st = 'go'; g.t0 = performance.now(); } } };
  g.down = () => { if (g.st === 'wait') g.st = 'early'; else if (g.st === 'go') { g.last = Math.round(performance.now() - g.t0); g.ms.push(g.last); g.st = 'res'; beep(800, .05); if (g.ms.length >= 5) { g.over = true; g.msg = 'Média: ' + Math.round(g.ms.reduce((a, b) => a + b) / 5) + ' ms'; } } else g.begin(); };
  g.draw = () => { const col = { wait: '#c62828', go: '#2e7d32', early: '#6a1b9a', res: '#1565c0' }[g.st]; R(0, 0, W, H, col); const tx = { wait: 'ESPERE O VERDE...', go: 'CLIQUE AGORA!', early: 'CEDO DEMAIS! toque para tentar', res: g.last + ' ms  — toque para continuar' }[g.st]; T(tx, W / 2, H / 2, '#fff', 20, 'center'); T('Rodada ' + Math.min(5, g.ms.length + (g.st === 'res' ? 0 : 1)) + '/5   ' + g.ms.join(' · ') , W / 2, 280, '#fff', 11, 'center'); };
};

/* 21 ─ Canhão */
const canhao = (g) => {
  const OX = 40, OY = 262;
  g.init = () => { g.score = 0; g.over = false; g.shots = 8; g.pr = null; g.target(); };
  g.target = () => { g.tx = rnd(300, 450); g.wall = Math.random() < .6 ? { x: rnd(160, g.tx - 60), h: rnd(40, 100) } : null; };
  g.vec = (x, y) => { const dx = x - OX, dy = y - OY, d = Math.hypot(dx, dy) || 1, v = cl(d * 2.6, 120, 560); return [dx / d * v, dy / d * v]; };
  g.down = (x, y) => { if (g.pr) return; const [vx, vy] = g.vec(x, y); g.pr = { x: OX, y: OY, vx, vy }; g.shots--; beep(180, .15); };
  g.update = (dt) => {
    if (!g.pr) { if (g.shots <= 0) { g.over = true; g.msg = 'ACABARAM OS TIROS'; } return; } const p = g.pr; p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.hypot(p.x - g.tx, p.y - 258) < 18) { g.score++; beep(900, .15); g.pr = null; g.shots = Math.min(8, g.shots + 2); g.target(); return; }
    if (p.y > 270 || p.x > W + 20 || p.x < -20 || (g.wall && p.x > g.wall.x && p.x < g.wall.x + 14 && p.y > 270 - g.wall.h)) { g.pr = null; beep(110, .15); }
  };
  g.draw = () => { R(0, 0, W, H, '#87ceeb'); R(0, 270, W, 40, '#6d4c41'); if (g.wall) R(g.wall.x, 270 - g.wall.h, 14, g.wall.h, '#795548'); CIR(g.tx, 258, 16, '#fff'); CIR(g.tx, 258, 11, '#e53935'); CIR(g.tx, 258, 5, '#fff'); if (!g.pr) { const [vx, vy] = g.vec(g.px, g.py); let x = OX, y = OY, a = vx, b = vy; for (let i = 0; i < 40; i++) { b += 420 * .05; x += a * .05; y += b * .05; if (y > 270) break; if (i % 2) CIR(x, y, 2, 'rgba(0,0,0,.35)'); } } const ang = Math.atan2(g.py - OY, g.px - OX); c.save(); c.translate(OX, OY); c.rotate(ang); R(0, -6, 36, 12, '#37474f'); c.restore(); CIR(OX, OY + 4, 14, '#263238'); if (g.pr) CIR(g.pr.x, g.pr.y, 5, '#111'); T('Tiros: ' + g.shots + '   (mire e toque)', W - 8, 14, '#234', 11, 'right'); };
};

/* 22 ─ Labirinto */
const labirinto = (g) => {
  const MW = 25, MH = 15, CS = 19, OX = 2, OY = 12;
  g.init = () => { g.score = 0; g.over = false; g.left = 90; g.gen(); };
  g.gen = () => { g.mz = Array.from({ length: MH }, () => Array(MW).fill(1)); const st = [[1, 1]]; g.mz[1][1] = 0; while (st.length) { const [x, y] = st[st.length - 1], n = shuffle([[2, 0], [-2, 0], [0, 2], [0, -2]]).filter(([a, b]) => g.mz[y + b] && g.mz[y + b][x + a] === 1); if (!n.length) { st.pop(); continue; } const [a, b] = n[0]; g.mz[y + b / 2][x + a / 2] = 0; g.mz[y + b][x + a] = 0; st.push([x + a, y + b]); } g.x = 1; g.y = 1; g.mt = 0; g.hold = false; };
  g.mv = (dx, dy) => { const nx = g.x + dx, ny = g.y + dy; if (g.mz[ny] && g.mz[ny][nx] === 0) { g.x = nx; g.y = ny; if (nx === MW - 2 && ny === MH - 2) { g.score++; g.left += 20; beep(900, .15); g.gen(); } } };
  g.key = (k) => { const m = AR[k]; if (m) g.mv(m[0], m[1]); };
  g.down = () => { g.hold = true; g.mt = 0; }; g.up = () => { g.hold = false; };
  g.update = (dt) => { g.left -= dt; if (g.left <= 0) { g.over = true; g.msg = 'TEMPO ESGOTADO'; return; } if (g.hold) { g.mt -= dt; if (g.mt <= 0) { g.mt = .09; const dx = g.px - (OX + g.x * CS + CS / 2), dy = g.py - (OY + g.y * CS + CS / 2); if (Math.hypot(dx, dy) > 8) { const [a, b] = dirTo(dx, dy); g.mv(a, b); } } } };
  g.draw = () => { R(0, 0, W, H, '#10141e'); g.mz.forEach((r, y) => r.forEach((v, x) => v && R(OX + x * CS, OY + y * CS, CS, CS, '#3f51b5'))); R(OX + (MW - 2) * CS + 3, OY + (MH - 2) * CS + 3, CS - 6, CS - 6, '#ffd54f'); CIR(OX + g.x * CS + CS / 2, OY + g.y * CS + CS / 2, 6, '#e8ebf2'); T('Tempo: ' + Math.ceil(g.left), W - 8, 6, '#fff', 11, 'right'); };
};

/* 23 ─ Quebra-cabeça 8 */
const puzzle8 = (g) => {
  g.nohud = true;
  g.init = () => { g.t = [1, 2, 3, 4, 5, 6, 7, 8, 0]; g.moves = 0; g.over = false; let z = 8, last = -1; for (let i = 0; i < 90; i++) { const n = [z - 3, z + 3, z % 3 ? z - 1 : -1, z % 3 < 2 ? z + 1 : -1].filter((k) => k >= 0 && k < 9 && k !== last); const k = pick(n); [g.t[z], g.t[k]] = [g.t[k], g.t[z]]; last = z; z = k; } };
  g.down = (x, y) => { if (!inR(x, y, 105, 20, 270, 270)) return; const i = Math.floor((x - 105) / 90) + 3 * Math.floor((y - 20) / 90), z = g.t.indexOf(0); if (Math.abs(i - z) === 3 || (Math.abs(i - z) === 1 && Math.floor(i / 3) === Math.floor(z / 3))) { [g.t[i], g.t[z]] = [g.t[z], g.t[i]]; g.moves++; beep(450, .03); if (g.t.every((v, k) => v === (k + 1) % 9)) { g.over = true; g.msg = 'RESOLVIDO em ' + g.moves; } } };
  g.update = () => {};
  g.draw = () => { R(0, 0, W, H, '#1a2030'); g.t.forEach((v, i) => { if (v) { R(107 + (i % 3) * 90, 22 + Math.floor(i / 3) * 90, 86, 86, '#5c6bc0'); T(v, 150 + (i % 3) * 90, 65 + Math.floor(i / 3) * 90, '#fff', 34, 'center'); } }); T('Jogadas: ' + g.moves, 400, 150, '#999', 11, 'center'); };
};

/* 24 ─ Forca */
const forca = (g) => {
  const WD = ['ABACAXI', 'COMPUTADOR', 'CHURRASCO', 'BRASIL', 'JANELA', 'GUITARRA', 'ELEFANTE', 'FOGUETE', 'CACHORRO', 'BICICLETA', 'MONTANHA', 'TELEFONE', 'CHOCOLATE', 'PIRATA', 'ASTRONAUTA', 'DINOSSAURO', 'GALAXIA', 'SORVETE', 'TARTARUGA', 'PIPOCA'];
  const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  g.nohud = true;
  g.init = () => { g.w = pick(WD); g.used = new Set(); g.err = 0; g.over = false; };
  g.guess = (l) => { if (g.used.has(l) || g.over) return; g.used.add(l); if (g.w.includes(l)) beep(700, .05); else { g.err++; beep(150, .1); } if ([...g.w].every((ch) => g.used.has(ch))) { g.over = true; g.msg = 'ACERTOU: ' + g.w; } else if (g.err >= 6) { g.over = true; g.msg = 'ERA: ' + g.w; } };
  g.down = (x, y) => { const r = y >= 235 && y < 265 ? 0 : y >= 268 && y < 298 ? 1 : -1, i = Math.floor((x - 19) / 34); if (r >= 0 && i >= 0 && i < 13) g.guess(AL[r * 13 + i]); };
  g.key = (k) => { if (k.length === 1 && /[a-z]/i.test(k)) g.guess(k.toUpperCase()); };
  g.update = () => {};
  g.draw = () => {
    R(0, 0, W, H, '#1c2420'); LN([[30, 220], [150, 220]], '#a1887f', 4); LN([[60, 220], [60, 30], [120, 30], [120, 55]], '#a1887f', 4);
    const e = g.err; c.strokeStyle = '#eee'; c.lineWidth = 3; if (e > 0) { c.beginPath(); c.arc(120, 70, 15, 0, 7); c.stroke(); } if (e > 1) LN([[120, 85], [120, 140]], '#eee', 3); if (e > 2) LN([[120, 95], [100, 120]], '#eee', 3); if (e > 3) LN([[120, 95], [140, 120]], '#eee', 3); if (e > 4) LN([[120, 140], [102, 172]], '#eee', 3); if (e > 5) LN([[120, 140], [138, 172]], '#eee', 3);
    [...g.w].forEach((ch, i) => { const x = 210 + i * 24; R(x, 130, 20, 3, '#eee'); if (g.used.has(ch) || g.over) T(ch, x + 10, 118, g.used.has(ch) ? '#fff' : '#ef5350', 20, 'center'); });
    T('Erros: ' + g.err + '/6', 210, 60, '#999', 12);
    [...AL].forEach((l, i) => { const x = 19 + (i % 13) * 34, y = i < 13 ? 235 : 268; btnD(x + 1, y, 31, 28, l, g.used.has(l) ? (g.w.includes(l) ? '#2e7d32' : '#7f2a2a') : '#35363c'); });
  };
};

/* 25 ─ Pedra, Papel e Tesoura */
const ppt = (g) => {
  const N = ['PEDRA', 'PAPEL', 'TESOURA'];
  const hand = (k, x, y, s, col) => { if (k === 0) CIR(x, y, s * .5, col); else if (k === 1) R(x - s * .4, y - s * .5, s * .8, s, col); else { LN([[x - s * .4, y - s * .5], [x + s * .4, y + s * .5]], col, 6); LN([[x + s * .4, y - s * .5], [x - s * .4, y + s * .5]], col, 6); } };
  g.nohud = true;
  g.init = () => { g.me = 0; g.cpu = 0; g.a = -1; g.b = -1; g.res = ''; g.over = false; };
  g.down = (x, y) => { if (y < 215 || y > 285) return; const i = Math.floor((x - 45) / 150); if (i < 0 || i > 2 || x - 45 - i * 150 > 130) return; g.a = i; g.b = ri(0, 3); if (g.a === g.b) g.res = 'EMPATE'; else if ((g.a - g.b + 3) % 3 === 1) { g.res = 'VOCÊ GANHOU A RODADA'; g.me++; beep(800, .1); } else { g.res = 'A MÁQUINA GANHOU'; g.cpu++; beep(150, .15); } if (g.me >= 5 || g.cpu >= 5) { g.over = true; g.msg = g.me >= 5 ? 'VOCÊ É O CAMPEÃO!' : 'A MÁQUINA VENCEU'; } };
  g.update = () => {};
  g.draw = () => { R(0, 0, W, H, '#232a3b'); T('VOCÊ ' + g.me + '  x  ' + g.cpu + ' MÁQUINA  (melhor de 9)', W / 2, 20, '#fff', 14, 'center'); if (g.a >= 0) { hand(g.a, 130, 100, 70, '#80deea'); hand(g.b, 350, 100, 70, '#ef9a9a'); T('x', W / 2, 100, '#999', 22, 'center'); T(N[g.a], 130, 160, '#80deea', 12, 'center'); T(N[g.b], 350, 160, '#ef9a9a', 12, 'center'); T(g.res, W / 2, 190, '#ffd54f', 13, 'center'); } else T('Escolha sua jogada', W / 2, 100, '#aaa', 14, 'center'); N.forEach((n, i) => { R(45 + i * 150, 215, 130, 70, '#35363c'); hand(i, 110 + i * 150, 240, 28, '#e8ebf2'); T(n, 110 + i * 150, 273, '#fff', 11, 'center'); }); };
};

/* 26 ─ Biscoito Clicker */
const clicker = (g) => {
  const UP = [['Cursor', 15, .3], ['Vovó', 100, 2], ['Fábrica', 600, 12], ['Mina', 3000, 60]];
  g.nohud = true;
  g.init = () => { g.cookies = 0; g.n = [0, 0, 0, 0]; g.pulse = 0; g.over = false; };
  g.cps = () => g.n.reduce((s, k, i) => s + k * UP[i][2], 0); g.cost = (i) => Math.ceil(UP[i][1] * Math.pow(1.15, g.n[i]));
  g.down = (x, y) => { if (Math.hypot(x - 125, y - 150) < 78) { g.cookies++; g.pulse = .12; beep(500 + Math.random() * 200, .03); return; } UP.forEach((u, i) => { if (inR(x, y, 250, 30 + i * 62, 220, 54) && g.cookies >= g.cost(i)) { g.cookies -= g.cost(i); g.n[i]++; beep(800, .08); } }); };
  g.update = (dt) => { g.cookies += g.cps() * dt; g.pulse = Math.max(0, g.pulse - dt); };
  g.draw = () => {
    R(0, 0, W, H, '#3e2723'); const r = 70 + g.pulse * 60; CIR(125, 150, r, '#d7a45b'); CIR(125, 150, r - 6, '#e3b46e'); [[-25, -30], [20, -35], [35, 10], [-40, 15], [0, 25], [-10, -5], [25, 40]].forEach(([a, b]) => CIR(125 + a, 150 + b, 7, '#4e342e'));
    T(Math.floor(g.cookies) + ' biscoitos', 125, 30, '#fff', 16, 'center'); T(g.cps().toFixed(1) + ' por segundo', 125, 52, '#d7ccc8', 11, 'center');
    UP.forEach((u, i) => { const can = g.cookies >= g.cost(i); R(250, 30 + i * 62, 220, 54, can ? '#6d4c41' : '#4e342e'); T(u[0] + '  x' + g.n[i], 260, 48 + i * 62, '#fff', 12); T('custo ' + g.cost(i) + '  (+' + u[2] + '/s)', 260, 68 + i * 62, can ? '#ffd54f' : '#9e8a82', 10); });
  };
};

/* 27 ─ Tron */
const tron = (g) => {
  g.nohud = true;
  g.init = () => { g.grid = Array.from({ length: 15 }, () => Array(24).fill(0)); g.p = { x: 4, y: 7, d: [1, 0] }; g.a = { x: 19, y: 7, d: [-1, 0] }; g.nd = [1, 0]; g.t = 0; g.over = false; g.grid[7][4] = 1; g.grid[7][19] = 2; };
  const free = (x, y) => x >= 0 && y >= 0 && x < 24 && y < 15 && !g.grid[y][x];
  g.set = (x, y) => { if (x !== -g.p.d[0] || y !== -g.p.d[1]) g.nd = [x, y]; };
  g.key = (k) => { const m = AR[k]; if (m) g.set(m[0], m[1]); };
  g.down = (x, y) => { const [dx, dy] = dirTo(x - (g.p.x * 20 + 10), y - (g.p.y * 20 + 10)); g.set(dx, dy); };
  g.update = (dt) => {
    g.t += dt; if (g.t < .1) return; g.t = 0; g.p.d = g.nd; const a = g.a;
    if (!free(a.x + a.d[0], a.y + a.d[1]) || Math.random() < .06) { const o = shuffle([[a.d[1], a.d[0]], [-a.d[1], -a.d[0]], a.d]).find((d) => free(a.x + d[0], a.y + d[1])); if (o) a.d = o; }
    const pn = [g.p.x + g.p.d[0], g.p.y + g.p.d[1]], an = [a.x + a.d[0], a.y + a.d[1]], pd = !free(...pn), ad = !free(...an) || (pn[0] === an[0] && pn[1] === an[1]);
    if (pd || ad) { g.over = true; g.msg = pd && ad ? 'EMPATE!' : pd ? 'VOCÊ BATEU!' : 'VOCÊ VENCEU!'; beep(pd ? 110 : 900, .3); return; }
    g.p.x = pn[0]; g.p.y = pn[1]; a.x = an[0]; a.y = an[1]; g.grid[pn[1]][pn[0]] = 1; g.grid[an[1]][an[0]] = 2;
  };
  g.draw = () => { R(0, 0, W, H, '#050810'); g.grid.forEach((r, y) => r.forEach((v, x) => v && R(x * 20 + 2, y * 20 + 2, 16, 16, v === 1 ? '#00e5ff' : '#ff9100'))); R(g.p.x * 20, g.p.y * 20, 20, 20, '#fff'); R(g.a.x * 20, g.a.y * 20, 20, 20, '#ffe0b2'); T('toque na direção que quer ir', W / 2, 300, '#556', 9, 'center'); };
};

/* 28 ─ Tiro ao Alvo */
const alvo = (g) => {
  g.init = () => { g.score = 0; g.over = false; g.left = 30; g.tg = []; g.sp = 0; g.fl = 0; };
  g.update = (dt) => { g.left -= dt; if (g.left <= 0) { g.over = true; g.msg = 'TEMPO!'; return; } g.sp -= dt; if (g.sp <= 0) { g.sp = rnd(.45, .9); g.tg.push({ x: rnd(40, W - 40), y: rnd(40, H - 40), r: rnd(20, 38), life: 1.8 }); } g.tg.forEach((t) => (t.life -= dt)); g.tg = g.tg.filter((t) => t.life > 0); g.fl = Math.max(0, g.fl - dt); };
  g.down = (x, y) => { for (let i = g.tg.length - 1; i >= 0; i--) { const t = g.tg[i], d = Math.hypot(x - t.x, y - t.y); if (d < t.r) { g.score += Math.ceil((1 - d / t.r) * 10) + (d < t.r * .2 ? 5 : 0); g.tg.splice(i, 1); beep(900 - d * 5, .05); return; } } g.score = Math.max(0, g.score - 1); g.fl = .15; beep(130, .05); };
  g.draw = () => { R(0, 0, W, H, g.fl > 0 ? '#5a2a2a' : '#26323a'); g.tg.forEach((t) => { const k = Math.min(1, t.life / .4), r = t.r * k; [1, .75, .5, .25].forEach((m, i) => CIR(t.x, t.y, r * m, i % 2 ? '#e53935' : '#fff')); CIR(t.x, t.y, r * .08, '#e53935'); }); T('Tempo: ' + Math.ceil(g.left), W - 8, 14, '#fff', 12, 'right'); };
};

/* 29 ─ Come-Pontos (Pac) */
const pac = (g) => {
  const PM = ['###################', '#........#........#', '#.##.###.#.###.##.#', '#.................#', '#.##.#.#####.#.##.#', '#....#...#...#....#', '####.###.#.###.####', '#.................#', '#.##.###.#.###.##.#', '#.................#', '###################'], CS = 24, OX = 12, OY = 23;
  g.init = () => { g.m = PM.map((r) => [...r].map((ch) => (ch === '#' ? 0 : 1))); [[1, 1], [17, 1], [1, 9], [17, 9]].forEach(([x, y]) => (g.m[y][x] = 3)); g.score = 0; g.over = false; g.lives = 3; g.pw = 0; g.left = g.m.flat().filter((v) => v === 1 || v === 3).length; g.reset(); };
  g.reset = () => { g.p = { x: 9, y: 7, d: [0, 0] }; g.nd = [0, 0]; g.gh = [{ x: 1, y: 1, d: [1, 0], c: '#ef5350' }, { x: 17, y: 9, d: [-1, 0], c: '#f48fb1' }, { x: 17, y: 1, d: [-1, 0], c: '#4dd0e1' }]; g.pt = 0; g.gt = 0; };
  const wall = (x, y) => !g.m[y] || g.m[y][x] === 0;
  g.key = (k) => { const m = AR[k]; if (m) g.nd = m; };
  g.down = (x, y) => { g.nd = dirTo(x - (OX + g.p.x * CS + CS / 2), y - (OY + g.p.y * CS + CS / 2)); };
  g.hit = () => { for (const h of g.gh) if (h.x === g.p.x && h.y === g.p.y) { if (g.pw > 0) { g.score += 50; h.x = 9; h.y = 5; beep(900, .1); } else { g.lives--; beep(110, .4); if (g.lives <= 0) { g.over = true; g.msg = 'PEGARAM VOCÊ!'; } else g.reset(); return; } } };
  g.update = (dt) => {
    g.pw = Math.max(0, g.pw - dt); g.pt += dt; g.gt += dt;
    if (g.pt > .14) { g.pt = 0; if (!wall(g.p.x + g.nd[0], g.p.y + g.nd[1]) && (g.nd[0] || g.nd[1])) g.p.d = g.nd; if (!wall(g.p.x + g.p.d[0], g.p.y + g.p.d[1])) { g.p.x += g.p.d[0]; g.p.y += g.p.d[1]; } const v = g.m[g.p.y][g.p.x]; if (v === 1 || v === 3) { g.m[g.p.y][g.p.x] = 2; g.left--; g.score += v === 3 ? 50 : 10; if (v === 3) g.pw = 6; beep(300, .02); if (!g.left) { g.over = true; g.msg = 'LIMPOU TUDO!'; } } g.hit(); }
    if (g.gt > (g.pw > 0 ? .3 : .2)) { g.gt = 0; for (const h of g.gh) { let o = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => !wall(h.x + d[0], h.y + d[1])); const nb = o.filter((d) => d[0] !== -h.d[0] || d[1] !== -h.d[1]); if (nb.length) o = nb; if (Math.random() < .65) { const s = g.pw > 0 ? -1 : 1; o.sort((a, b) => s * (Math.abs(h.x + a[0] - g.p.x) + Math.abs(h.y + a[1] - g.p.y) - Math.abs(h.x + b[0] - g.p.x) - Math.abs(h.y + b[1] - g.p.y))); h.d = o[0]; } else h.d = pick(o); h.x += h.d[0]; h.y += h.d[1]; } g.hit(); }
  };
  g.draw = () => {
    R(0, 0, W, H, '#000'); g.m.forEach((r, y) => r.forEach((v, x) => { const px = OX + x * CS, py = OY + y * CS; if (v === 0) R(px + 2, py + 2, CS - 4, CS - 4, '#1a3cff'); else if (v === 1) CIR(px + CS / 2, py + CS / 2, 2.5, '#ffe0b2'); else if (v === 3) CIR(px + CS / 2, py + CS / 2, 6, '#fff'); }));
    const cx = OX + g.p.x * CS + CS / 2, cy = OY + g.p.y * CS + CS / 2, a = Math.atan2(g.p.d[1], g.p.d[0] || (g.p.d[1] ? 0 : 1)), m = .25 + .2 * Math.sin(performance.now() / 80); c.fillStyle = '#ffeb3b'; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 10, a + m, a + Math.PI * 2 - m); c.fill();
    g.gh.forEach((h) => { const x = OX + h.x * CS + CS / 2, y = OY + h.y * CS + CS / 2; CIR(x, y - 2, 10, g.pw > 0 ? (g.pw < 2 && Math.floor(g.pw * 6) % 2 ? '#fff' : '#3949ab') : h.c); R(x - 10, y - 2, 20, 11, g.pw > 0 ? '#3949ab' : h.c); CIR(x - 4, y - 4, 3, '#fff'); CIR(x + 4, y - 4, 3, '#fff'); });
    T('Vidas: ' + g.lives, W - 8, 10, '#888', 11, 'right');
  };
};

/* 30 ─ Cor Certa (Stroop) */
const corcerta = (g) => {
  const NM = ['VERMELHO', 'AZUL', 'VERDE', 'AMARELO'], CO = ['#e53935', '#1e88e5', '#43a047', '#fdd835'];
  g.init = () => { g.score = 0; g.over = false; g.lives = 3; g.left = 30; g.streak = 0; g.nw(); };
  g.nw = () => { g.w = ri(0, 4); do g.ink = ri(0, 4); while (g.ink === g.w && Math.random() < .7); };
  g.ans = (i) => { if (g.over) return; if (i === g.ink) { g.score += 1 + Math.floor(g.streak / 3); g.streak++; beep(800, .05); g.left = Math.min(30, g.left + .5); } else { g.lives--; g.streak = 0; beep(130, .15); if (g.lives <= 0) { g.over = true; g.msg = 'ERROU DEMAIS!'; } } g.nw(); };
  g.update = (dt) => { g.left -= dt; if (g.left <= 0) { g.over = true; g.msg = 'TEMPO!'; } };
  g.key = (k) => { if ('1234'.includes(k) && k) g.ans(+k - 1); };
  g.down = (x, y) => { for (let i = 0; i < 4; i++) if (inR(x, y, 30 + (i % 2) * 220, 190 + Math.floor(i / 2) * 58, 200, 50)) g.ans(i); };
  g.draw = () => { R(0, 0, W, H, '#1a1d29'); T('Toque no nome da COR DA TINTA, não da palavra!', W / 2, 24, '#999', 11, 'center'); T(NM[g.w], W / 2, 100, CO[g.ink], 52, 'center'); NM.forEach((n, i) => btnD(30 + (i % 2) * 220, 190 + Math.floor(i / 2) * 58, 200, 50, n, '#2b3045')); T('Vidas: ' + g.lives + '   Tempo: ' + Math.ceil(g.left), W - 8, 54, '#889', 11, 'right'); };
};

const LIST = [['snake', 'Snake', snake], ['pong', 'Pong', pong], ['breakout', 'Breakout', breakout], ['flappy', 'Flappy', flappy], ['dino', 'Dino Corrida', dino], ['invaders', 'Invasores', invaders], ['meteoros', 'Meteoros', meteoros], ['tetris', 'Tetris', tetris], ['g2048', '2048', g2048], ['memoria', 'Memória', memoria],
  ['velha', 'Jogo da Velha', velha], ['minas', 'Campo Minado', minas], ['toupeira', 'Toupeira', toupeira], ['simon', 'Simon', simon], ['ligue4', 'Ligue 4', ligue4], ['lights', 'Lights Out', lights], ['frutas', 'Frutas', frutas], ['sapo', 'Sapo', sapo], ['pulo', 'Pulo', pulo], ['reflexo', 'Reflexo', reflexo],
  ['canhao', 'Canhão', canhao], ['labirinto', 'Labirinto', labirinto], ['puzzle8', 'Quebra-cabeça', puzzle8], ['forca', 'Forca', forca], ['ppt', 'Pedra Papel Tesoura', ppt], ['clicker', 'Biscoito Clicker', clicker], ['tron', 'Tron', tron], ['alvo', 'Tiro ao Alvo', alvo], ['pac', 'Come-Pontos', pac], ['corcerta', 'Cor Certa', corcerta]];
export const GAMES = LIST.map(([id, name, f]) => ({ id, name, make() { const g = { px: W / 2, py: H / 2, held: new Set(), name }; f(g); return g; } }));
