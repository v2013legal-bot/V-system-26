import { sintetizar, SR } from './tts.js';
import { MAKER_CONTROLS, makerDefaults, clampMakerValue, analyzeFormants, vocodeSpeech } from './ttsmst_extension/extension.js';
import { GAMES, setCtx, setBeep } from './games.js';
import { normalizeInput, loadPage } from './browser.js';

/* ═════════════ Base ═════════════ */
const canvas = document.querySelector('#screen');
const startControl = document.querySelector('#start-control');
const ctx = canvas.getContext('2d');
const W = 640, H = 480;
const FONT = 'bold 14px monospace', SMALL = '11px monospace', TINY = '10px monospace';
const C = { bg: '#0a32b4', dark: '#2d2d32', bar: '#505055', silver: '#c8cbd2', white: '#fff', black: '#050609', road: '#1e2026', mute: '#aeb5c4', field: '#17191f' };

/* ═════════════ Tema (Wallpaper) ═════════════ */
const PAL = {
  bg:  ['#0a32b4', '#0b6e4f', '#7a1f5c', '#b3261e', '#1d1d1f', '#00838f', '#5e35b1', '#c25e00', '#2e7d32', '#37474f'],
  bar: ['#505055', '#1b2a6b', '#12503a', '#6b1b45', '#7a2a22', '#3a3a3a', '#005f69', '#4527a0', '#8a4500', '#26323a'],
  win: ['#2d2d32', '#1a2347', '#173b2d', '#3b1830', '#3a1a18', '#101114', '#0e3b40', '#2a1a55', '#4a2c08', '#1f2a30'],
};
const PRESETS = [
  ['Clássico', '#0a32b4', '#505055', '#2d2d32'], ['Floresta', '#0b6e4f', '#12503a', '#173b2d'],
  ['Uva', '#5e35b1', '#4527a0', '#2a1a55'], ['Pôr do sol', '#c25e00', '#8a4500', '#4a2c08'], ['Noite', '#1d1d1f', '#3a3a3a', '#101114'],
];
const DEFAULT_THEME = { bg: '#0a32b4', bar: '#505055', win: '#2d2d32', style: 'solid' };
let theme = { ...DEFAULT_THEME };
try { Object.assign(theme, JSON.parse(localStorage.getItem('v26_theme') || '{}')); } catch (e) {}
function applyTheme() { C.bg = theme.bg; C.bar = theme.bar; C.dark = theme.win; document.body.style.background = theme.bg; try { localStorage.setItem('v26_theme', JSON.stringify(theme)); } catch (e) {} }
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function hsl(h, s, l) { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }
applyTheme();

/* ═════════════ Áudio ═════════════ */
let ac = null;
function getAC() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} return ac; }
let wave = 'square';
function sound(freq = 440, duration = .15, type = wave) {
  const a = getAC(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type === 'square' ? 'square' : 'sine'; o.frequency.value = Math.min(freq, 1800);
  g.gain.setValueAtTime(.045, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + duration);
  o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + duration);
}
// Sonzinho de boot: arpejo brilhante + acorde suave
function startupChime() {
  const a = getAC(); if (!a) return; const t0 = a.currentTime + .03;
  const note = (f, at, dur, vol, type = 'sine') => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + at + dur);
    o.connect(g); g.connect(a.destination); o.start(t0 + at); o.stop(t0 + at + dur + .05);
  };
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { note(f, i * .13, .9, .09); note(f * 2, i * .13, .5, .025, 'triangle'); });
  [523.25, 659.25, 783.99].forEach((f) => note(f, .55, 1.4, .045, 'triangle'));
  note(1568, .6, 1.1, .02);
}

/* ═════════════ Sistema de arquivos virtual (Archiver) ═════════════ */
const F = (content) => ({ type: 'file', content });
const defaultFS = () => ({ type: 'dir', children: {
  Documentos: { type: 'dir', children: {
    'leia-me.txt': F('Bem-vindo ao Archiver!\nClique num item para selecionar; clique de novo (ou em ABRIR) para entrar na pasta ou abrir o arquivo.\nVocê pode criar pastas e arquivos com os botões abaixo.'),
    'ideias.txt': F('- Pintar o fundo no app Wallpaper\n- Testar todas as vozes do TTS Master\n- Bater o recorde no Car Game'),
  } },
  Imagens: { type: 'dir', children: { 'logo.txt': F('  __   __ ___  __\n  \\ \\ / /|_  )/ /\n   \\ V /  / // _ \\\n    \\_/  /___\\___/\n   V_system_26') } },
  Musica: { type: 'dir', children: { 'playlist.txt': F('1. Sonzinho de boot (Login)\n2. Bip do Car Game\n3. Vozes do TTS Master') } },
  'games+': { type: 'dir', children: { 'Car Game.app': { type: 'file', app: 'car_game', content: '' } } },
  ttsmst_extension: { type: 'dir', hidden: true, ro: true, children: {
    'extension.js': F('Extensão TTS Master · Fazedor de TTS · síntese por formantes'),
  } },
  Downloads: { type: 'dir', children: {} },
  Sistema: { type: 'dir', ro: true, children: {
    'boot.log': F('[ ok ] kernel V26\n[ ok ] canvas 640x480\n[ ok ] audio\n[ ok ] login\n[ ok ] archiver\n[ ok ] tts-master'),
    'v_system.cfg': F('usuario=Usuário\nversao=26\nsom_de_boot=ligado'),
  } },
} });
let fs = defaultFS();
try { const s = JSON.parse(localStorage.getItem('v26_fs') || 'null'); if (s && s.type === 'dir') fs = s; } catch (e) {}
function ensureFS() { const d = defaultFS().children; for (const k of ['games+', 'Downloads', 'ttsmst_extension']) if (!fs.children[k]) fs.children[k] = d[k]; fs.children.ttsmst_extension.hidden = true; }
ensureFS();
function ensureGames() {
  try { if (localStorage.getItem('v26_gv') === '1') return; } catch (e) {}
  const d = fs.children['games+']; for (const g of GAMES) { const k = g.name + '.game'; if (!d.children[k]) d.children[k] = { type: 'file', game: g.id, content: '' }; }
  try { localStorage.setItem('v26_gv', '1'); localStorage.setItem('v26_fs', JSON.stringify(fs)); } catch (e) {}
}
ensureGames();
let shortcuts = [['games+'].join('/')]; // atalhos fixados no desktop (caminhos "a/b")
try { const s = JSON.parse(localStorage.getItem('v26_shortcuts') || 'null'); if (Array.isArray(s)) shortcuts = s; } catch (e) {}
const saveShortcuts = () => { try { localStorage.setItem('v26_shortcuts', JSON.stringify(shortcuts)); } catch (e) {} };
function saveFS() { try { localStorage.setItem('v26_fs', JSON.stringify(fs)); return true; } catch (e) { toast('Sem espaço no navegador para salvar tudo'); return false; } }
let fsPath = [], sel = null, fsScroll = 0, confirmDel = null;
function dirAt(path) { let d = fs; for (const p of path) { d = d.children[p]; if (!d || d.type !== 'dir') return null; } return d; }
function listDir(path) { const d = dirAt(path) || fs; return Object.entries(d.children).filter(([, item]) => !item.hidden || path.includes('ttsmst_extension')).sort((a, b) => (a[1].type === b[1].type ? a[0].localeCompare(b[0]) : a[1].type === 'dir' ? -1 : 1)); }
const inRO = (path) => path.some((_, i) => dirAt(path.slice(0, i + 1))?.ro);
function uniqueName(d, base, ext = '') { let n = base + ext, i = 2; while (d.children[n]) n = `${base}-${i++}${ext}`; return n; }

/* ═════════════ TTS Master ═════════════ */
const VOICES = [
  { id: 'fred', name: 'Fred', desc: 'robô clássico', p: { pitch: -4, nasal: .3, speed: .95, body: .3 }, s: 'Bip bop. Eu sou um robô muito sério e gosto de batata.' },
  { id: 'zarvox', name: 'Zarvox', desc: 'alienígena', p: { pitch: -8, nasal: 1, nasalFreq: 520, vibDepth: 20, vibRate: 9, timbre: -200 }, s: 'Saudações, terráqueos. Viemos em paz e queremos pão de queijo.' },
  { id: 'trinoids', name: 'Trinoids', desc: 'trio espacial', p: { pitch: 6, nasal: .9, nasalFreq: 700, vibDepth: 25, vibRate: 12 }, s: 'Nós somos os trinoides, e chegamos para dançar!' },
  { id: 'badnews', name: 'Bad News', desc: 'más notícias', p: { pitch: -22, speed: .7, body: 1, breath: .3 }, s: 'Tenho péssimas notícias. A segunda-feira chegou.' },
  { id: 'goodnews', name: 'Good News', desc: 'animadão', p: { pitch: 3, speed: 1.15, vibDepth: 6, vibRate: 6 }, s: 'Tenho ótimas notícias! Hoje é sexta-feira!' },
  { id: 'hysterical', name: 'Hysterical', desc: 'em pânico', p: { pitch: 10, speed: 1.8, vibDepth: 18, vibRate: 11 }, s: 'Socorro! A pipoca estourou e eu não sei o que fazer!' },
  { id: 'deranged', name: 'Deranged', desc: 'maluco', p: { pitch: 2, speed: 1.4, vibDepth: 30, vibRate: 14, nasal: .7 }, s: 'Eu vi uma banana falando, e ela me contou tudo!' },
  { id: 'whisper', name: 'Whisper', desc: 'sussurro', p: { breath: 1, body: .1, speed: .9 }, s: 'Psiu. Não conta pra ninguém, mas o gato sabe a senha.' },
  { id: 'princess', name: 'Princess', desc: 'realeza', p: { pitch: 12, timbre: 350, speed: 1.05 }, s: 'Meu reino por um brigadeiro, querido súdito.' },
  { id: 'junior', name: 'Junior', desc: 'criancinha', p: { pitch: 14, timbre: 500, speed: 1.1 }, s: 'Mamãe, posso comer sorvete antes do almoço?' },
  { id: 'ralph', name: 'Ralph', desc: 'rouco grave', p: { pitch: -14, timbre: -250, breath: .4 }, s: 'Eu sou o rei do churrasco, e a picanha me obedece.' },
  { id: 'albert', name: 'Albert', desc: 'gripado', p: { pitch: -2, nasal: 1, nasalFreq: 350 }, s: 'Estou gripado, mas ainda consigo falar muito bem.' },
  { id: 'bubbles', name: 'Bubbles', desc: 'debaixo d\'água', p: { pitch: 7, vibDepth: 40, vibRate: 15, speed: .9 }, s: 'Blub blub. Estou morando dentro de um aquário.' },
  { id: 'cellos', name: 'Cellos', desc: 'violoncelo', p: { pitch: -18, vibDepth: 25, vibRate: 5, speed: .6, body: 1 }, s: 'Lá lá lá. Eu canto grave porque sou um violoncelo.' },
  { id: 'organ', name: 'Pipe Organ', desc: 'órgão', p: { pitch: -10, vibDepth: 8, vibRate: 3, speed: .5, formantQ: 3, body: .8 }, s: 'Esta é a voz do órgão, tocando na catedral.' },
  { id: 'boing', name: 'Boing', desc: 'pulando', p: { pitch: 16, vibDepth: 40, vibRate: 8, speed: 1.3 }, s: 'Pulei tanto que o chão pediu desculpas.' },
  { id: 'bells', name: 'Bells', desc: 'sininho', p: { pitch: 20, formantQ: 20, speed: .7, vibDepth: 5, vibRate: 4 }, s: 'Ding dong. São quatro horas da tarde.' },
  { id: 'gorila', name: 'Gorila', desc: 'gigante', p: { pitch: -30, speed: .6, timbre: -350, body: 1 }, s: 'Eu sou o gorila gigante. Cuidado com as bananas!' },
  { id: 'esquilo', name: 'Esquilo', desc: 'muito café', p: { pitch: 24, speed: 1.6, timbre: 600 }, s: 'Eu tomei muito café e agora corro em círculos!' },
  { id: 'vovo', name: 'Vovô', desc: 'contador de histórias', p: { pitch: -6, speed: .75, vibDepth: 14, vibRate: 6, breath: .35 }, s: 'No meu tempo, a internet vinha de carro.' },
];
let ttsText = 'Olá, eu sou o TTS Master!', voiceSel = 0, speakingId = null, busyId = null, speakToken = 0, srcNode = null;
let ttsTab = 'voices', makerParams = makerDefaults(), makerFormants = null, makerCarrier = null, makerAudioName = '', makerMode = 'vowels';
let makerSliderDrag = null;
const makerUpload = document.createElement('input'); makerUpload.type = 'file'; makerUpload.accept = 'audio/*'; makerUpload.hidden = true; document.body.appendChild(makerUpload);
const makerPresetPicker = document.createElement('input'); makerPresetPicker.type = 'file'; makerPresetPicker.accept = '.ttsmst,application/json'; makerPresetPicker.hidden = true; document.body.appendChild(makerPresetPicker);
makerPresetPicker.addEventListener('change', async () => {
  const file = makerPresetPicker.files?.[0]; if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error('Arquivo grande demais');
    const preset = JSON.parse(await file.text());
    if (preset.format !== 'ttsmst' || preset.version !== 1) throw new Error('Formato .ttsmst inválido');
    ttsText = typeof preset.text === 'string' ? preset.text : '';
    const voiceIndex = VOICES.findIndex((voice) => voice.id === preset.voice);
    if (voiceIndex >= 0) voiceSel = voiceIndex;
    makerMode = preset.mode === 'carrier' ? 'carrier' : 'vowels';
    makerParams = makerDefaults();
    for (const control of MAKER_CONTROLS) {
      const value = Number(preset.controls?.[control.id]);
      if (Number.isFinite(value)) makerParams[control.id] = clampMakerValue(control.id, value);
    }
    makerFormants = Array.isArray(preset.formants) && preset.formants.length === 3 && preset.formants.every((value) => Number.isFinite(value) && value >= 100 && value <= 8000) ? preset.formants : null;
    toast('Preset .ttsmst carregado');
  } catch (error) { console.error(error); toast('Não consegui carregar esse .ttsmst'); }
  makerPresetPicker.value = ''; draw();
});
makerUpload.addEventListener('change', async () => {
  const file = makerUpload.files?.[0]; if (!file) return;
  makerAudioName = file.name;
  try {
    const audio = await getAC().decodeAudioData(await file.arrayBuffer());
    makerCarrier = audio;
    makerFormants = analyzeFormants(audio);
    toast(makerFormants ? `Áudio carregado · perfil F1 ${Math.round(makerFormants[0])} Hz` : 'Áudio carregado como carrier');
  } catch (e) { console.error(e); toast('Não consegui analisar esse áudio'); }
  makerUpload.value = ''; draw();
});
const synthCache = new Map();
function stopSpeech() { speakToken++; if (srcNode) { try { srcNode.stop(); } catch (e) {} srcNode = null; } speakingId = busyId = null; }
function speak(text, i) {
  const v = VOICES[i]; text = (text || '').trim();
  if (!text) { toast('Digite um texto primeiro'); return; }
  if (ttsTab === 'maker' && makerMode === 'carrier' && !makerCarrier) { toast('Envie um áudio para usar como carrier'); return; }
  stopSpeech(); const my = speakToken; busyId = v.id; voiceSel = i; getAC(); draw();
  setTimeout(() => {
    if (my !== speakToken) return;
    const params = ttsTab === 'maker' ? { ...v.p, ...makerParams, referenceFormants: makerMode === 'vowels' ? makerFormants : null } : v.p;
    const key = v.id + '|' + text + '|' + JSON.stringify(params); let s = synthCache.get(key);
    try { if (!s) { s = sintetizar(text, params); if (synthCache.size > 30) synthCache.clear(); synthCache.set(key, s); } } catch (e) { console.error(e); busyId = null; draw(); return; }
    const a = getAC(); if (!a || !s.length) { busyId = null; draw(); return; }
    const output = ttsTab === 'maker' && makerMode === 'carrier' ? vocodeSpeech(s, makerCarrier, SR, makerParams.vowelMix) : s;
    const buf = a.createBuffer(1, output.length, SR); buf.copyToChannel(output, 0);
    const node = a.createBufferSource(); node.buffer = buf; node.connect(a.destination);
    node.onended = () => { if (srcNode === node) { srcNode = null; speakingId = null; draw(); } };
    srcNode = node; busyId = null; speakingId = v.id; node.start(); draw();
  }, 30);
}

/* ═════════════ Estado ═════════════ */
let screen = 'login', loadStart = 0, password = '', mouse = { x: 320, y: 240 }, active = null, dirty = true;
let note = 'Escreva algo aqui...', noteFile = null, speed = 25, carX = 310, score = 0, obstacles = [], lastTick = performance.now(), over = false;
let keyboardOpen = false, draft = '', keyboardTarget = 'text', keyboardNumbers = false, toastMsg = null;
const apps = [
  { id: 'text', label: 'Text App', icon: 'T' }, { id: 'games', label: 'games+', icon: 'folder' }, { id: 'tts', label: 'TTS Master', icon: '☺' },
  { id: 'settings', label: 'Settings', icon: '⚙' }, { id: 'wallpaper', label: 'Wallpaper', icon: '◐' }, { id: 'archiver', label: 'Archiver', icon: '▤' }, { id: 'browser', label: 'WorldConnect1', icon: 'earth' },
].map((a, i) => ({ ...a, x: 10 + i * 90 }));
const WIN = { browser: [0, 35, 640, 445], game: [70, 46, 500, 400], viewer: [100, 60, 440, 370], text: [100, 160, 440, 260], car_game: [100, 160, 440, 260], settings: [100, 160, 440, 260], wallpaper: [60, 55, 520, 380], archiver: [40, 50, 560, 390], tts: [40, 48, 560, 400] };
const TITLES = { browser: 'WorldConnect1', viewer: 'Visualizador', text: 'Bloco de Notas [Real]', car_game: 'V_Car Game - Desvie!', settings: 'Painel de Configurações', wallpaper: 'Wallpaper - Cores do Sistema', archiver: 'Archiver - Arquivos', tts: 'TTS Master - Vozes' };

function toast(t, ms = 2200) { toastMsg = { t, until: performance.now() + ms }; draw(); }
function draw() { dirty = true; }

/* ═════════════ Primitivas (com áreas clicáveis) ═════════════ */
let hits = [], modalFrom = 0;
function rect(x, y, w, h, fill, r = 0, stroke = null, lw = 1) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); } }
function text(str, x, y, color = C.white, font = SMALL, align = 'left') { ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'top'; ctx.textAlign = align; ctx.fillText(str, x, y); ctx.textAlign = 'left'; }
const hit = (x, y, w, h, fn) => hits.push({ x, y, w, h, fn });
function btn(x, y, w, h, label, fn, o = {}) {
  rect(x, y, w, h, o.fill || (o.on ? '#777a83' : '#35363c'), 4, o.stroke || (o.on ? C.silver : '#555761'));
  text(label, x + w / 2, y + (h - 11) / 2 + 1, o.color || C.white, o.font || TINY, 'center'); hit(x, y, w, h, fn);
}
function wrapLines(str, maxW, font = SMALL) {
  ctx.font = font; const out = [];
  for (const para of String(str).split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } out.push(line); }
  return out;
}
function openKeyboard(target, initial) { keyboardTarget = target; draft = initial || ''; keyboardNumbers = false; keyboardOpen = true; draw(); }

/* ═════════════ Login & boot ═════════════ */
let immersiveRequested = false, orientationFallback = false;
function syncOrientationFallback() {
  document.body.classList.toggle('landscape-fallback', orientationFallback && innerHeight > innerWidth);
}
function enterFullscreenLandscape() {
  if (immersiveRequested) return;
  immersiveRequested = true;
  const fallback = () => { orientationFallback = true; syncOrientationFallback(); resizeCanvas(); };
  const root = document.documentElement;
  if (document.fullscreenElement) {
    lockLandscape();
  } else if (root.requestFullscreen) {
    root.requestFullscreen().then(lockLandscape).catch(fallback);
  } else fallback();
  function lockLandscape() {
    try {
      const orientation = window.screen?.orientation;
      if (orientation?.lock) Promise.resolve(orientation.lock('landscape')).then(() => {
        orientationFallback = innerHeight > innerWidth; syncOrientationFallback(); resizeCanvas();
      }).catch(fallback);
      else fallback();
    } catch (e) { fallback(); }
  }
}
function doLogin() { if (screen !== 'login') return; startControl.hidden = true; enterFullscreenLandscape(); keyboardOpen = false; screen = 'loading'; loadStart = performance.now(); getAC(); sound(660, .06, 'sine'); draw(); }
startControl.addEventListener('click', doLogin);
function logout() { stopSpeech(); active = null; password = ''; keyboardOpen = false; screen = 'login'; sound(440, .12, 'sine'); draw(); }

function drawLogin(t) {
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, mix(theme.bg, '#000000', .6)); g.addColorStop(1, theme.bg);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) {
    const x = W / 2 + Math.cos(t / 3200 + i * 1.3) * 230, y = H / 2 + Math.sin(t / 2700 + i * 2) * 150, r = 90 + i * 14;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(255,255,255,.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const d = new Date();
  text('V_system_26', 16, 14, C.silver, FONT);
  text(d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), W - 16, 12, C.white, 'bold 20px monospace', 'right');
  text(d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), W - 16, 36, C.silver, TINY, 'right');
  // avatar
  ctx.beginPath(); ctx.arc(320, 78, 36, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.silver; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(320, 78, 35, 0, 7); ctx.clip();
  ctx.fillStyle = C.silver; ctx.beginPath(); ctx.arc(320, 68, 12, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(320, 106, 24, 20, 0, 0, 7); ctx.fill(); ctx.restore();
  text('Usuário', 320, 122, C.white, 'bold 16px monospace', 'center');
  rect(210, 148, 220, 30, 'rgba(5,6,9,.65)', 6, '#8e9ab0');
  const shown = '●'.repeat(password.length);
  text(password ? shown.slice(-20) : 'Senha (qualquer uma)', 222, 157, password ? C.white : '#9aa0ad', SMALL);
  if (Math.floor(t / 500) % 2 === 0 && password) text('▍', 222 + Math.min(password.length, 20) * 8.6, 157, C.white, SMALL);
  hit(210, 148, 220, 30, () => openKeyboard('pass', password));
  btn(250, 192, 140, 32, 'ENTRAR  →', doLogin, { fill: '#e3e8f2', color: '#10141e', stroke: C.white, font: 'bold 12px monospace' });
  text('Toque na senha para digitar • Enter também entra', 320, 230, C.silver, '9px monospace', 'center');
  text('V_system_26 · Beta', 320, 458, 'rgba(255,255,255,.45)', TINY, 'center');
}
const BOOT_MSGS = ['Iniciando kernel V26...', 'Montando Archiver...', 'Carregando vozes do TTS Master...', 'Aplicando cores do Wallpaper...', 'Bem-vindo, Usuário!'];
function drawLoading(now) {
  const p = Math.min(1, (now - loadStart) / 2600);
  ctx.fillStyle = mix(theme.bg, '#000000', .8); ctx.fillRect(0, 0, W, H);
  text('V_system_26', 320, 160, C.white, 'bold 34px monospace', 'center');
  text('OS Real', 320, 204, C.silver, FONT, 'center');
  rect(170, 270, 300, 14, '#0b0e16', 7, '#555761');
  rect(172, 272, Math.max(10, 296 * p), 10, mix(theme.bg, '#ffffff', .55), 5);
  text(BOOT_MSGS[Math.min(BOOT_MSGS.length - 1, Math.floor(p * BOOT_MSGS.length))], 320, 296, C.silver, SMALL, 'center');
  if (p >= 1) { screen = 'desktop'; startupChime(); toast('Bem-vindo, Usuário!', 2600); }
}

/* ═════════════ Desktop ═════════════ */
function openApp(id) {
  active = id; over = false; keyboardOpen = false;
  if (id === 'car_game') { score = 0; carX = 305; obstacles = [{ x: 250, y: 208 }]; }
  if (id === 'archiver') { confirmDel = null; }
  if (id === 'browser' && !br.hist.length) navigate('wc://home');
  sound({ browser: 700, text: 440, car_game: 550, tts: 660, settings: 750, wallpaper: 820, archiver: 520 }[id] || 600, .13); draw();
}
function drawBackground() {
  if (theme.style === 'gradient') { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, theme.bg); g.addColorStop(1, mix(theme.bg, '#000000', .55)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  else { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); }
  if (theme.style === 'grid') { ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.beginPath(); for (let x = 0; x <= W; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } for (let y = 0; y <= H; y += 32) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); }
}
function drawDesktop() {
  drawBackground();
  rect(0, 0, W, 35, C.bar);
  text('V_system_26 | OS Real', 15, 10, C.white, FONT);
  text('X: ' + Math.round(mouse.x) + ' Y: ' + Math.round(mouse.y), 372, 12, C.silver, SMALL);
  text(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 520, 10, C.white, FONT);
  btn(572, 6, 58, 23, 'SAIR', logout, { fill: mix(C.bar, '#000000', .35) });
  const icon = (x, y, label, glyph, on, fn) => {
    rect(x, y, 84, 80, C.dark, 6, on ? C.white : C.silver, 2);
    if (glyph === 'earth') { const ex = x + 42, ey = y + 28; ctx.save(); ctx.beginPath(); ctx.arc(ex, ey, 22, 0, 7); ctx.clip(); ctx.fillStyle = '#1e78d4'; ctx.fillRect(ex - 22, ey - 22, 44, 44); ctx.fillStyle = '#43a850'; ctx.beginPath(); ctx.ellipse(ex - 8, ey - 8, 10, 7, -.5, 0, 7); ctx.ellipse(ex + 9, ey + 8, 8, 11, .3, 0, 7); ctx.ellipse(ex + 12, ey - 12, 5, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(ex - 10, ey - 12, 8, 4, -.6, 0, 7); ctx.fill(); ctx.restore(); ctx.beginPath(); ctx.arc(ex, ey, 22, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#06255f'; ctx.stroke(); } else if (glyph === 'folder') { rect(x + 27, y + 18, 30, 20, '#e0b84a', 3); rect(x + 27, y + 12, 14, 8, '#e0b84a', 2); } else text(glyph, x + 42, y + 12, C.silver, 'bold 23px monospace', 'center');
    text(label.length > 14 ? label.slice(0, 13) + '…' : label, x + 42, y + 52, C.white, label.length > 11 ? '9px monospace' : SMALL, 'center'); hit(x, y, 84, 80, fn);
  };
  apps.forEach((a) => icon(a.x, 60, a.label, a.icon, active === a.id, () => (a.id === 'games' ? openPath(['games+']) : openApp(a.id))));
  shortcuts = shortcuts.filter((p) => dirAt(p.split('/')));
  shortcuts.slice(0, 7).forEach((p, i) => { const path = p.split('/'); icon(10 + i * 90, 150, path[path.length - 1], 'folder', false, () => openPath(path)); rect(10 + i * 90 + 4, 154, 10, 10, C.white, 2); text('↗', 10 + i * 90 + 9, 154, C.black, 'bold 9px monospace', 'center'); });
  if (active) drawWindow();
}
function drawWindow() {
  const [x, y, w, h] = WIN[active];
  hit(x, y, w, h, () => {}); // janela absorve cliques
  rect(x, y, w, h, C.dark, 10); rect(x, y, w, 30, C.bar, 10); ctx.fillStyle = C.dark; ctx.fillRect(x, y + 20, w, 10);
  text(active === 'game' ? 'games+ — ' + cur.name : active === 'browser' ? 'WorldConnect1' + (br.title ? ' — ' + br.title.slice(0, 44) : '') : TITLES[active], x + 10, y + 8, C.white, FONT);
  rect(x + w - 26, y + 5, 18, 18, '#35363c', 3); text('×', x + w - 17, y + 6, '#eee', 'bold 15px monospace', 'center');
  hit(x + w - 26, y + 5, 20, 20, () => { if (active === 'tts') stopSpeech(); active = null; draw(); });
  ({ browser: appBrowser, game: appGame, viewer: appViewer, text: appText, car_game: appCar, settings: appSettings, wallpaper: appWallpaper, archiver: appArchiver, tts: appTTS })[active]();
}

/* ── WorldConnect1 (navegador) ── */
let jsOn = true; try { jsOn = localStorage.getItem('v26_wc_js') !== '0'; } catch (e) {}
const br = { js: jsOn, hist: [], idx: -1, url: '', title: '', loading: false, token: 0, t0: 0, cache: new Map(), bm: [] };
try { br.bm = JSON.parse(localStorage.getItem('v26_wc_bm') || '[]'); } catch (e) {}
let frame = null;
function ensureFrame() {
  if (frame) return; frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts allow-forms'); frame.title = 'WorldConnect1';
  frame.style.cssText = 'position:fixed;border:0;background:#fff;display:none;z-index:5;touch-action:auto'; document.body.appendChild(frame);
  window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow) return; const d = e.data; if (!d || d.wc !== 1 || typeof d.url !== 'string') return;
    if (d.type === 'nav' && /^(https?|wc):/i.test(d.url)) navigate(d.url);
  });
}
function syncFrame() {
  const show = screen === 'desktop' && active === 'browser' && !keyboardOpen;
  if (!show && !frame) return; ensureFrame(); frame.style.display = show ? 'block' : 'none';
  if (show) { const sx = innerWidth / W, sy = innerHeight / H; Object.assign(frame.style, { left: '0px', top: 102 * sy + 'px', width: innerWidth + 'px', height: 378 * sy + 'px' }); }
}
async function navigate(input, o = {}) {
  const url = normalizeInput(input), my = ++br.token; br.loading = true; br.t0 = performance.now(); ensureFrame(); draw();
  let page = url.startsWith('wc://') ? null : br.cache.get(url); if (!o.reload && !o.fresh && page) { /* volta/avança usa cache */ } else { page = await loadPage(url, br.bm, br.hist, br.js); if (my === br.token && !page.error) { br.cache.set(url, page); if (br.cache.size > 25) br.cache.delete(br.cache.keys().next().value); } }
  if (my !== br.token) return;
  frame.srcdoc = page.html; br.url = url; br.title = page.title || ''; br.loading = false;
  if (o.push !== false) { br.hist = br.hist.slice(0, br.idx + 1); br.hist.push({ url, title: br.title }); br.idx = br.hist.length - 1; } else if (br.hist[br.idx]) br.hist[br.idx].title = br.title;
  draw();
}
const goHist = (d) => { const i = br.idx + d; if (i < 0 || i >= br.hist.length) return; br.idx = i; navigate(br.hist[i].url, { push: false }); };
function toggleBookmark() {
  if (br.url.startsWith('wc://')) { toast('Abra um site para favoritar'); return; }
  const i = br.bm.findIndex((b) => b.url === br.url); if (i >= 0) { br.bm.splice(i, 1); toast('Favorito removido'); } else { br.bm.push({ url: br.url, title: br.title }); toast('★ Favoritado'); }
  try { localStorage.setItem('v26_wc_bm', JSON.stringify(br.bm)); } catch (e) {} br.cache.delete('wc://home'); draw();
}
function appBrowser() {
  const by = 70, nav = (x, label, fn, on = true) => btn(x, by, 30, 26, label, on ? fn : () => {}, { font: 'bold 14px monospace', color: on ? C.white : '#777' });
  nav(8, '◀', () => goHist(-1), br.idx > 0); nav(42, '▶', () => goHist(1), br.idx < br.hist.length - 1); nav(76, br.loading ? '✕' : '⟳', () => (br.loading ? (br.token++, br.loading = false) : navigate(br.url || 'wc://home', { reload: true, push: false }))); nav(110, '⌂', () => navigate('wc://home'));
  rect(146, by, 374, 26, '#f4f6fb', 13, '#8e9ab0'); const shown = br.url.startsWith('wc://') ? '' : br.url;
  text((shown || 'Pesquise ou digite um endereço').slice(0, 50), 162, by + 7, shown ? '#10141e' : '#8a93a6', SMALL); hit(146, by, 374, 26, () => openKeyboard('browserurl', shown));
  btn(524, by, 34, 26, br.js ? 'JS✓' : 'JS✗', () => { br.js = !br.js; try { localStorage.setItem('v26_wc_js', br.js ? '1' : '0'); } catch (e) {} br.cache.clear(); toast(br.js ? 'JavaScript dos sites ligado (via Python)' : 'JavaScript dos sites desligado'); if (br.url) navigate(br.url, { reload: true, push: false }); }, { fill: br.js ? '#2e7d32' : '#555761', font: 'bold 10px monospace' });
  btn(562, by, 38, 26, 'IR', () => openKeyboard('browserurl', shown), { fill: '#f2b705', color: '#3a2a00', stroke: '#c79200', font: 'bold 12px monospace' });
  const fav = br.bm.some((b) => b.url === br.url); btn(604, by, 28, 26, fav ? '★' : '☆', toggleBookmark, { font: 'bold 15px monospace', color: fav ? '#ffd54f' : C.white });
  rect(0, 102, 640, 378, '#fff'); text(br.loading ? 'Carregando...' : 'WorldConnect1', 320, 280, '#8a93a6', FONT, 'center');
  if (br.loading) { const p = ((performance.now() - br.t0) % 1200) / 1200; rect(0, 99, 640, 3, '#243a78'); rect(p * 500, 99, 140, 3, '#f2b705'); }
}

/* ── Games+ ── */
let cur = null, gameDown = false, lastFrame = performance.now(), lastPointer = 1;
setCtx(ctx); setBeep((f, d) => sound(f, d, 'sine'));
function startGame(id) { const def = GAMES.find((g) => g.id === id); if (!def) return; cur = def.make(); cur.init(); active = 'game'; keyboardOpen = false; sound(660, .1, 'sine'); draw(); }
function appGame() {
  const ax = 80, ay = 84;
  ctx.save(); ctx.translate(ax, ay); ctx.beginPath(); ctx.rect(0, 0, 480, 310); ctx.clip();
  try { cur.draw(); } catch (e) { console.error(e); }
  if (!cur.nohud) text('PONTOS ' + cur.score, 6, 4, 'rgba(255,255,255,.85)', 'bold 12px monospace');
  if (cur.over) { rect(110, 105, 260, 90, 'rgba(5,6,9,.88)', 8, C.silver); text(cur.msg || 'FIM DE JOGO', 240, 120, C.white, 'bold 16px monospace', 'center'); if (!cur.nohud) text('Pontos: ' + cur.score, 240, 146, C.silver, FONT, 'center'); text('toque para jogar de novo', 240, 170, C.mute, TINY, 'center'); }
  ctx.restore();
  hit(ax, ay, 480, 310, (x, y) => { try { canvas.setPointerCapture(lastPointer); } catch (e) {} if (cur.over) { cur.init(); return; } cur.px = x - ax; cur.py = y - ay; gameDown = true; cur.down && cur.down(x - ax, y - ay); });
  btn(80, 406, 120, 26, '↻ REINICIAR', () => cur.init());
  btn(210, 406, 150, 26, '← pasta games+', () => openPath(['games+']));
  text('setas / toque / mouse', 558, 413, C.mute, TINY, 'right');
}

/* ── Visualizador de imagens ── */
function appViewer() {
  rect(112, 96, 416, 322, '#0b0d12', 4, '#555761');
  const n = viewing, im = n && imgOf(n);
  if (im && im.complete && im.naturalWidth) { const k = Math.min(408 / im.naturalWidth, 314 / im.naturalHeight, 4), w = im.naturalWidth * k, h = im.naturalHeight * k; ctx.drawImage(im, 320 - w / 2, 257 - h / 2, w, h); }
  else text('Carregando...', 320, 250, C.silver, SMALL, 'center');
}

/* ── Importar / baixar ── */
let pendingPicker = false;
const picker = document.createElement('input'); picker.type = 'file'; picker.multiple = true; picker.style.display = 'none'; document.body.appendChild(picker);
canvas.addEventListener('click', () => { if (pendingPicker) { pendingPicker = false; picker.value = ''; picker.click(); } });
function destDir() { if (!inRO(fsPath) && dirAt(fsPath)) return dirAt(fsPath); ensureFS(); return fs.children.Downloads; }
const isTextLike = (mime, name) => /^text\//.test(mime) || /json|javascript|xml/.test(mime) || /\.(txt|md|json|js|css|html|csv|log|cfg|ini|xml)$/i.test(name);
function storeFile(name, blob, mime) {
  if (/\.exe$/i.test(name)) return storeExe(name, blob);
  return new Promise((ok) => {
    if (blob.size > 2.5 * 1024 * 1024) { toast('Arquivo grande demais (máx. 2,5 MB): ' + name); return ok(false); }
    const r = new FileReader(), asText = isTextLike(mime, name);
    r.onload = () => { const d = destDir(), n = uniqueName(d, name.replace(/\.[^.]*$/, '') || 'arquivo', (name.match(/\.[^.]*$/) || [''])[0]); d.children[n] = asText ? F(String(r.result)) : { type: 'file', content: '', data: String(r.result), mime }; sel = n; saveFS(); ok(n); };
    r.onerror = () => ok(false); asText ? r.readAsText(blob) : r.readAsDataURL(blob);
  });
}
// Programas .exe ficam no disco do sistema (sem o limite de 2,5 MB); o Archiver guarda só a referência
async function exeApi(path, body) {
  const r = await fetch('/api/exe/' + path, { method: 'POST', headers: { 'X-V26': '1' }, body }), j = await r.json();
  if (!r.ok) throw new Error(j.error); return j;
}
async function storeExe(name, blob) {
  try {
    const { id } = await exeApi('upload?name=' + encodeURIComponent(name), blob);
    const d = destDir(), n = uniqueName(d, name.replace(/\.exe$/i, '') || 'programa', '.exe');
    d.children[n] = { type: 'file', content: '', exe: id }; sel = n; saveFS(); return n;
  } catch (e) { toast('Não consegui importar ' + name, 4000); return false; }
}
async function runExe(name, id) {
  toast('Abrindo ' + name + '...', 6000);
  try { await exeApi('run?id=' + id); } catch (e) { toast(e.message || 'Não consegui executar', 4000); }
}
picker.addEventListener('change', async () => { let c = 0; for (const f of picker.files) if (await storeFile(f.name, f, f.type)) c++; if (c) { toast(c + ' arquivo(s) importado(s)'); sound(880, .1, 'sine'); } draw(); });
async function downloadUrl(u) {
  if (!u || u === 'https://') return; if (!/^https?:\/\//i.test(u)) u = (/^(localhost|127\.|192\.168\.)/.test(u) ? 'http://' : 'https://') + u;
  toast('Baixando...', 8000);
  try {
    const r = await fetch(u); if (!r.ok) throw new Error(r.status); const b = await r.blob();
    let name = decodeURIComponent((new URL(u).pathname.split('/').filter(Boolean).pop() || new URL(u).hostname)).replace(/[\/\\]/g, '-');
    if (!/\.[a-z0-9]{1,5}$/i.test(name)) name += /^text\/html/.test(b.type) ? '.html' : /^text\//.test(b.type) ? '.txt' : /^image\/(\w+)/.test(b.type) ? '.' + b.type.split('/')[1] : '';
    const n = await storeFile(name, b, b.type || 'application/octet-stream');
    if (n) { toast('Baixado: ' + n); sound(880, .1, 'sine'); }
  } catch (e) { toast('Falha: o site bloqueou o download (CORS) ou está offline', 4000); }
  draw();
}
window.addEventListener('paste', (e) => { if (keyboardOpen) { draft += (e.clipboardData?.getData('text') || '').replace(/\s+/g, ' '); draw(); } });

/* ── Text App ── */
function saveNote() {
  let d = noteFile && dirAt(noteFile.path), path = noteFile?.path;
  if (!d || (noteFile && inRO(noteFile.path))) { path = ['Documentos']; d = dirAt(path) || (fs.children.Documentos = { type: 'dir', children: {} }); noteFile = { path, name: uniqueName(d, 'nota', '.txt') }; }
  d.children[noteFile.name] = F(note); saveFS(); toast('Salvo em ' + '/' + path.join('/') + '/' + noteFile.name); sound(880, .1, 'sine');
}
function appText() {
  text('NOTAS / DOCUMENTO' + (noteFile ? '  —  ' + noteFile.name : ''), 120, 201, C.mute, TINY);
  rect(120, 218, 390, 112, C.field, 4, C.silver); hit(120, 218, 390, 112, () => openKeyboard('text', note));
  wrapLines(note || ' ', 370).slice(0, 5).forEach((l, i) => text(l, 130, 227 + i * 19, C.white));
  if (!note) text('Clique aqui para escrever...', 130, 227, '#9aa0ad');
  btn(120, 345, 120, 28, '⌨  EDITAR', () => openKeyboard('text', note));
  btn(250, 345, 120, 28, '💾 SALVAR', saveNote);
  btn(380, 345, 130, 28, 'LIMPAR NOTA', () => { note = ''; noteFile = null; });
  text('Salva na pasta Documentos do Archiver', 120, 383, C.mute, '9px monospace');
}

/* ── Car Game ── */
function appCar() {
  rect(150, 190, 340, 220, C.road); ctx.setLineDash([13, 11]); ctx.strokeStyle = '#777982'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(320, 200); ctx.lineTo(320, 405); ctx.stroke(); ctx.setLineDash([]);
  text('SCORE  ' + String(score).padStart(3, '0'), 163, 199, C.white, FONT);
  rect(carX, 366, 30, 35, C.silver, 4); rect(carX + 5, 371, 20, 8, '#727783', 2); rect(carX + 4, 395, 6, 4, '#303139'); rect(carX + 20, 395, 6, 4, '#303139');
  obstacles.forEach((o) => { rect(o.x, o.y, 25, 25, C.black, 4); rect(o.x + 5, o.y + 4, 15, 4, '#53545a', 2); });
  if (over) { rect(190, 270, 260, 54, '#090b11', 6, C.silver, 1); text('BATEU!  Score: ' + score, 216, 287, C.white, FONT); text('CLIQUE PARA REINICIAR', 210, 308, C.silver, TINY); }
  hit(150, 190, 340, 220, (x) => { if (over) { openApp('car_game'); return; } moveCar(x < 320 ? -40 : 40); sound(800 + score * 20, .05, 'sine'); });
}
function moveCar(d) { carX = Math.max(160, Math.min(460, carX + d)); score++; draw(); }

/* ── Settings ── */
function appSettings() {
  text('VELOCIDADE DO MOUSE', 120, 205, C.mute, TINY); text(speed + ' px / ação', 120, 224, C.white, FONT);
  rect(120, 254, 260, 7, '#4c5059', 4); rect(120, 254, (speed - 5) / 45 * 260, 7, '#d0d2d8', 4);
  [5, 15, 25, 35, 50].forEach((v) => rect(120 + (v - 5) / 45 * 260 - 3, 251, 6, 13, v === speed ? C.white : '#858993', 2));
  hit(115, 245, 270, 32, (x) => { speed = Math.max(5, Math.min(50, Math.round(Math.round(5 + (x - 120) / 260 * 45) / 5) * 5)); });
  btn(120, 276, 30, 24, '−', () => { speed = Math.max(5, speed - 5); }, { font: 'bold 14px monospace' }); btn(350, 276, 30, 24, '+', () => { speed = Math.min(50, speed + 5); }, { font: 'bold 14px monospace' });
  text('FORMA DE ONDA', 120, 321, C.mute, TINY);
  ['square', 'sine'].forEach((v, i) => btn(120 + i * 90, 345, 78, 29, v.toUpperCase(), () => { wave = v; sound(600, .1, wave); }, { on: wave === v }));
}

/* ── Wallpaper ── */
function appWallpaper() {
  const set = (k, v) => { theme[k] = v; applyTheme(); sound(700, .05, 'sine'); };
  text('TEMAS PRONTOS', 80, 96, C.mute, TINY);
  PRESETS.forEach(([n, bg, bar, win], i) => {
    const x = 80 + i * 98; rect(x, 112, 90, 32, bg, 4, theme.bg === bg && theme.bar === bar && theme.win === win ? C.white : '#555761', 2);
    rect(x + 2, 132, 86, 10, bar, 3); text(n, x + 45, 116, C.white, TINY, 'center');
    hit(x, 112, 90, 32, () => { Object.assign(theme, { bg, bar, win }); applyTheme(); sound(700, .06, 'sine'); });
  });
  [['bg', 'COR DO FUNDO', 160], ['bar', 'COR DA BARRA E TÍTULOS', 228], ['win', 'COR DAS JANELAS E ÍCONES', 296]].forEach(([k, label, y]) => {
    text(label, 80, y, C.mute, TINY);
    PAL[k].forEach((c, i) => { const x = 80 + i * 46; rect(x, y + 16, 40, 34, c, 4, theme[k] === c ? C.white : '#555761', theme[k] === c ? 3 : 1); hit(x, y + 16, 40, 34, () => set(k, c)); });
  });
  text('ESTILO DO FUNDO', 80, 362, C.mute, TINY);
  [['solid', 'LISO'], ['gradient', 'GRADIENTE'], ['grid', 'GRADE']].forEach(([v, l], i) => btn(80 + i * 98, 380, 90, 28, l, () => set('style', v), { on: theme.style === v }));
  btn(380, 380, 90, 28, 'ALEATÓRIO', () => { const h = Math.floor(Math.random() * 360); Object.assign(theme, { bg: hsl(h, 65, 36), bar: hsl(h, 25, 26), win: hsl(h, 30, 16) }); applyTheme(); sound(900, .06, 'sine'); });
  btn(478, 380, 82, 28, 'RESTAURAR', () => { theme = { ...DEFAULT_THEME }; applyTheme(); sound(500, .08, 'sine'); });
}

/* ── Archiver ── */
function openPath(path) { fsPath = [...path]; sel = null; fsScroll = 0; confirmDel = null; openApp('archiver'); }
let viewing = null; const imgCache = new Map(); let audioEl = null;
function imgOf(n) { let im = imgCache.get(n.data); if (!im) { im = new Image(); im.onload = draw; im.src = n.data; imgCache.set(n.data, im); } return im; }
const mimeOf = (n) => (n.mime || '').split(';')[0];
function openFsItem(name) {
  const d = dirAt(fsPath), n = d?.children[name]; if (!n) return;
  if (n.type === 'dir') { fsPath = [...fsPath, name]; sel = null; fsScroll = 0; sound(600, .05, 'sine'); }
  else if (n.app) openApp(n.app);
  else if (n.game) startGame(n.game);
  else if (n.exe) runExe(name, n.exe);
  else if (n.data) {
    if (mimeOf(n).startsWith('image/')) { viewing = n; active = 'viewer'; draw(); }
    else if (mimeOf(n).startsWith('audio/')) { try { audioEl?.pause(); audioEl = new Audio(n.data); audioEl.play(); toast('Tocando: ' + name); } catch (e) { toast('Não consegui tocar'); } }
    else toast('Sem programa para abrir ' + name);
  }
  else { note = n.content; noteFile = { path: [...fsPath], name }; openApp('text'); toast('Aberto: ' + name); }
}
function appArchiver() {
  const x0 = 55, items = listDir(fsPath), rows = 10;
  fsScroll = Math.max(0, Math.min(fsScroll, Math.max(0, items.length - rows)));
  btn(x0, 88, 40, 24, '↑', () => { if (fsPath.length) { fsPath = fsPath.slice(0, -1); sel = null; fsScroll = 0; sound(500, .05, 'sine'); } }, { font: 'bold 13px monospace' });
  rect(x0 + 46, 88, 484, 24, C.field, 4, '#555761'); text('V:/' + fsPath.join('/'), x0 + 56, 94, C.white, SMALL);
  rect(x0, 118, 320, 252, C.field, 4, '#555761');
  items.slice(fsScroll, fsScroll + rows).forEach(([name, n], i) => {
    const y = 122 + i * 24, on = sel === name;
    if (on) rect(x0 + 3, y, 314, 22, '#3a4252', 3);
    if (n.type === 'dir') { rect(x0 + 10, y + 6, 18, 12, '#e0b84a', 2); rect(x0 + 10, y + 3, 8, 5, '#e0b84a', 2); } else if (n.app || n.game) { rect(x0 + 10, y + 3, 18, 16, n.game ? '#b78cf0' : '#5fbf6a', 3); text('▶', x0 + 19, y + 6, C.black, 'bold 10px monospace', 'center'); } else if (n.data) { rect(x0 + 11, y + 3, 16, 16, '#6aa7e8', 2); rect(x0 + 14, y + 12, 10, 5, '#fff', 1); } else { rect(x0 + 13, y + 3, 12, 16, '#e8ebf2', 2); rect(x0 + 16, y + 8, 6, 2, '#777'); rect(x0 + 16, y + 12, 6, 2, '#777'); }
    text(name.length > 30 ? name.slice(0, 29) + '…' : name, x0 + 36, y + 5, C.white);
    hit(x0 + 3, y, 314, 22, () => { if (sel === name) openFsItem(name); else { sel = name; confirmDel = null; sound(700, .03, 'sine'); } });
  });
  if (!items.length) text('(pasta vazia)', x0 + 12, 132, '#9aa0ad');
  btn(x0 + 322, 118, 22, 124, '▲', () => { fsScroll--; }); btn(x0 + 322, 246, 22, 124, '▼', () => { fsScroll++; });
  // pré-visualização
  rect(x0 + 352, 118, 178, 252, C.field, 4, '#555761');
  const n = sel && dirAt(fsPath)?.children[sel];
  if (!n) text('Selecione um item', x0 + 362, 128, '#9aa0ad', TINY);
  else {
    text(sel.length > 20 ? sel.slice(0, 19) + '…' : sel, x0 + 362, 126, C.white, 'bold 11px monospace');
    if (n.type === 'dir') text(Object.keys(n.children).length + ' item(ns)' + (n.ro ? ' · somente leitura' : ''), x0 + 362, 144, C.mute, TINY);
    else if (n.exe) text('Programa — ABRIR para executar', x0 + 362, 144, C.mute, '9px monospace');
    else if (n.app || n.game) text(n.game ? 'Jogo — ABRIR para jogar' : 'Programa — ABRIR para executar', x0 + 362, 144, C.mute, '9px monospace');
    else if (n.data) {
      text(Math.round(n.data.length * .75 / 1024) + ' KB · ' + (mimeOf(n) || 'arquivo'), x0 + 362, 144, C.mute, '9px monospace');
      if (mimeOf(n).startsWith('image/')) { const im = imgOf(n); if (im.complete && im.naturalWidth) { const k = Math.min(158 / im.naturalWidth, 150 / im.naturalHeight, 1); ctx.drawImage(im, x0 + 362, 164, im.naturalWidth * k, im.naturalHeight * k); } }
    }
    else { text(n.content.length + ' bytes', x0 + 362, 144, C.mute, TINY); wrapLines(n.content, 158, TINY).slice(0, 14).forEach((l, i) => text(l, x0 + 362, 164 + i * 14, '#dfe3ec', TINY)); }
  }
  const ro = inRO(fsPath);
  btn(x0, 380 - 4 + 4, 100, 26, 'ABRIR', () => sel && openFsItem(sel), { on: !!sel });
  btn(x0 + 108, 376, 104, 26, '+ PASTA', () => ro ? toast('Pasta protegida') : openKeyboard('newdir', ''));
  btn(x0 + 220, 376, 104, 26, '+ ARQUIVO', () => ro ? toast('Pasta protegida') : openKeyboard('newfile', ''));
  const target = sel && dirAt(fsPath)?.children[sel]?.type === 'dir' ? [...fsPath, sel] : fsPath, tkey = target.join('/'), pinned = shortcuts.includes(tkey);
  btn(x0, 408, 150, 26, pinned ? '★ REMOVER ATALHO' : '☆ ATALHO NO DESKTOP', () => {
    if (!target.length) { toast('Entre numa pasta (ou selecione uma)'); return; }
    shortcuts = pinned ? shortcuts.filter((p) => p !== tkey) : [...shortcuts, tkey]; saveShortcuts(); toast(pinned ? 'Atalho removido' : 'Atalho criado: ' + target[target.length - 1]); sound(780, .08, 'sine');
  }, { on: pinned });
  btn(x0 + 158, 408, 150, 26, '⬆ IMPORTAR ARQUIVO', () => { pendingPicker = true; });
  btn(x0 + 316, 408, 150, 26, '⬇ BAIXAR DA WEB', () => openKeyboard('url', 'https://'));
  btn(x0 + 332, 376, 120, 26, confirmDel === sel && sel ? 'CONFIRMAR?' : 'EXCLUIR', () => {
    if (!sel) return; if (ro) { toast('Pasta protegida'); return; }
    if (confirmDel !== sel) { confirmDel = sel; return; }
    delete dirAt(fsPath).children[sel]; toast('Excluído: ' + sel); sel = null; confirmDel = null; saveFS(); sound(300, .1, 'sine');
  }, { fill: confirmDel === sel && sel ? '#8a2a2a' : undefined });
}

/* ── TTS Master ── */
function appTTS() {
  btn(60, 62, 118, 24, 'VOZES', () => { ttsTab = 'voices'; draw(); }, { on: ttsTab === 'voices' });
  btn(184, 62, 118, 24, 'FAZEDOR', () => { ttsTab = 'maker'; draw(); }, { on: ttsTab === 'maker' });
  if (ttsTab === 'maker') { appTTSMaker(); return; }
  text('TEXTO PARA FALAR', 60, 86, C.mute, TINY);
  rect(60, 100, 410, 30, C.field, 4, C.silver); text((ttsText || 'Clique para escrever...').slice(0, 50), 70, 109, ttsText ? C.white : '#9aa0ad'); text('⌨', 448, 107, C.silver, 'bold 15px monospace');
  hit(60, 100, 410, 30, () => openKeyboard('tts', ttsText));
  btn(480, 100, 100, 30, '▶ FALAR', () => speak(ttsText, voiceSel), { fill: '#e3e8f2', color: '#10141e', font: 'bold 11px monospace' });
  text('VOZES — toque numa voz para ouvir o texto com ela', 60, 142, C.mute, TINY);
  VOICES.forEach((v, i) => {
    const x = 60 + (i % 4) * 130, y = 158 + Math.floor(i / 4) * 44, on = voiceSel === i, talk = speakingId === v.id, busy = busyId === v.id;
    rect(x, y, 124, 38, talk ? '#4a6a3a' : on ? '#4a5060' : '#35363c', 5, on ? C.white : '#555761', on ? 2 : 1);
    text((talk ? '♪ ' : busy ? '… ' : '') + v.name, x + 8, y + 6, C.white, 'bold 11px monospace'); text(v.desc, x + 8, y + 22, C.mute, '9px monospace');
    hit(x, y, 124, 38, () => speak(ttsText, i));
  });
  const v = VOICES[voiceSel];
  text('Voz: ' + v.name + (busyId ? '  (sintetizando...)' : speakingId ? '  (falando...)' : ''), 60, 384, C.white, SMALL);
  btn(60, 404, 150, 28, '😜 FRASE DA VOZ', () => speak(v.s, voiceSel));
  btn(220, 404, 120, 28, '🎲 ALEATÓRIA', () => { const i = Math.floor(Math.random() * VOICES.length); speak(VOICES[i].s, i); });
  btn(350, 404, 90, 28, '■ PARAR', () => { stopSpeech(); draw(); });
}

function appTTSMaker() {
  btn(60, 82, 218, 24, '1 · PERFIL VOCÁLICO', () => { makerMode = 'vowels'; draw(); }, { on: makerMode === 'vowels', font: '9px monospace' });
  btn(284, 82, 218, 24, '2 · ÁUDIO COMO CARRIER', () => { makerMode = 'carrier'; draw(); }, { on: makerMode === 'carrier', font: '9px monospace' });
  text('TEXTO', 60, 112, C.mute, TINY);
  rect(60, 124, 410, 26, C.field, 4, C.silver); text((ttsText || 'Clique para escrever...').slice(0, 48), 70, 132, ttsText ? C.white : '#9aa0ad');
  hit(60, 124, 410, 26, () => openKeyboard('tts', ttsText));
  btn(480, 124, 100, 26, '▶ GERAR', () => speak(ttsText, voiceSel), { fill: '#e3e8f2', color: '#10141e', font: 'bold 11px monospace' });
  const left = 60, right = 340, startY = 158, gap = 23;
  MAKER_CONTROLS.forEach((control, i) => {
    const col = i < 5 ? 0 : 1, row = i % 5, x = col ? right : left, y = startY + row * gap;
    const value = makerParams[control.id], norm = (value - control.min) / (control.max - control.min), sx = x + 106, sw = 94;
    text(control.id === 'vowelMix' && makerMode === 'carrier' ? 'Mistura carrier' : control.label, x, y, C.silver, '9px monospace');
    text(control.format(value), x + 102, y, C.white, '9px monospace', 'right');
    rect(sx, y + 12, sw, 5, '#454b58', 3); rect(sx, y + 12, Math.max(5, sw * norm), 5, '#7ba9ff', 3);
    ctx.beginPath(); ctx.arc(sx + sw * norm, y + 14.5, 5, 0, Math.PI * 2); ctx.fillStyle = C.white; ctx.fill();
    hit(sx - 4, y + 6, sw + 8, 18, (px) => { makerSliderDrag = { id: control.id, sx, sw, min: control.min, max: control.max }; setMakerSlider(px); });
  });
  btn(60, 278, 180, 28, '↑ ÁUDIO DE REFERÊNCIA', () => makerUpload.click(), { font: '9px monospace' });
  text(makerAudioName ? makerAudioName.slice(0, 29) : 'Envie voz, canto ou outro áudio', 250, 286, C.mute, '9px monospace');
  const sourceStatus = makerMode === 'carrier'
    ? makerCarrier ? `Carrier pronto · ${makerAudioName}` : 'Envie áudio para usar como carrier'
    : makerFormants ? `Formantes: ${makerFormants.map((f) => Math.round(f)).join(' / ')} Hz` : 'Envie áudio para extrair o perfil das vogais';
  text(sourceStatus.slice(0, 72), 60, 310, makerCarrier ? '#9fc3ff' : C.mute, '9px monospace');
  text(makerMode === 'carrier' ? 'Texto controla as bandas; o áudio fornece o som-base' : 'Texto preserva as palavras; o áudio colore as vogais', 60, 330, C.mute, '9px monospace');
  btn(60, 348, 154, 24, '↓ SALVAR .ttsmst', saveMakerPreset, { font: '9px monospace' });
  btn(220, 348, 170, 24, '↑ CARREGAR .ttsmst', () => { makerPresetPicker.value = ''; makerPresetPicker.click(); }, { font: '9px monospace' });
  btn(60, 376, 120, 28, '▶ OUVIR', () => speak(ttsText, voiceSel), { fill: '#e3e8f2', color: '#10141e', font: 'bold 11px monospace' });
  btn(188, 376, 120, 28, '■ PARAR', () => { stopSpeech(); draw(); });
}
function saveMakerPreset() {
  const preset = {
    format: 'ttsmst', version: 1, text: ttsText, voice: VOICES[voiceSel]?.id || VOICES[0].id,
    mode: makerMode, controls: makerParams, formants: makerFormants,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'tts-master.ttsmst'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Preset .ttsmst salvo');
}
function setMakerSlider(px) {
  if (!makerSliderDrag) return;
  const { id, sx, sw, min, max } = makerSliderDrag;
  makerParams[id] = clampMakerValue(id, min + (max - min) * Math.max(0, Math.min(1, (px - sx) / sw)));
  draw();
}

/* ═════════════ Teclado virtual ═════════════ */
function drawKeyboard() {
  modalFrom = hits.length;
  hit(0, 245, W, 235, () => {}); hit(0, 0, W, 245, () => {});
  rect(0, 245, W, 235, '#111722'); text('TECLADO VIRTUAL', 28, 254, '#9ca8be', TINY);
  rect(25, 270, 590, 29, '#090d15', 4, '#4c586e');
  const shown = keyboardTarget === 'pass' ? '●'.repeat(draft.length) : draft; text(shown.slice(-56) + '▍', 36, 278, C.white, SMALL);
  const rows = keyboardNumbers ? [['1234567890', 94, 307], ['@#$%&-*+/', 116, 342], ['()!?.,:', 147, 377]] : [['QWERTYUIOP', 94, 307], ['ASDFGHJKL', 116, 342], ['ZXCVBNM', 147, 377]];
  rows.forEach(([keys, rx, ry]) => [...keys].forEach((k, i) => { const x = rx + i * 45; rect(x, ry, 40, 29, '#343d4d', 4, '#758198'); text(k, x + 20, ry + 8, C.white, 'bold 12px monospace', 'center'); hit(x, ry, 40, 29, () => { draft += k; }); }));
  const key = (label, x, y, w, fn, fill) => { rect(x, y, w, y === 377 ? 29 : 30, fill || '#343d4d', 4, '#758198'); text(label, x + w / 2, y + 9, fill ? '#111722' : C.white, 'bold 10px monospace', 'center'); hit(x, y, w, 30, fn); };
  key('⌫', 475, 377, 58, () => { draft = draft.slice(0, -1); });
  key(keyboardNumbers ? 'ABC' : '123', 96, 412, 54, () => { keyboardNumbers = !keyboardNumbers; });
  key('ESPAÇO', 158, 412, 268, () => { draft += ' '; }); key('LIMPAR', 432, 412, 78, () => { draft = ''; }); key('OK', 516, 412, 60, finishTyping, '#bac7d9');
}
function finishTyping() {
  const v = draft; keyboardOpen = false;
  if (keyboardTarget === 'text') note = v;
  else if (keyboardTarget === 'tts') ttsText = v;
  else if (keyboardTarget === 'browserurl') { navigate(v); }
  else if (keyboardTarget === 'url') { downloadUrl(v.trim()); }
  else if (keyboardTarget === 'pass') { password = v; doLogin(); return; }
  else if (keyboardTarget === 'newdir' || keyboardTarget === 'newfile') {
    const name = v.trim().replace(/[\/\\]/g, '-'), d = dirAt(fsPath);
    if (name && d) {
      if (keyboardTarget === 'newdir') { const n = uniqueName(d, name); d.children[n] = { type: 'dir', children: {} }; sel = n; }
      else { const n = uniqueName(d, name.replace(/\.txt$/i, ''), '.txt'); d.children[n] = F(''); sel = n; }
      saveFS(); toast('Criado: ' + sel);
    }
  }
  sound(900, .08, 'sine'); draw();
}

/* ═════════════ Render & entrada ═════════════ */
function render(now) {
  hits = []; modalFrom = 0; ctx.clearRect(0, 0, W, H); syncFrame();
  if (screen === 'login') drawLogin(now); else if (screen === 'loading') drawLoading(now); else drawDesktop();
  if (screen !== 'loading' && keyboardOpen) drawKeyboard();
  if (toastMsg) { ctx.font = FONT; const w = ctx.measureText(toastMsg.t).width + 32; rect((W - w) / 2, 446, w, 28, 'rgba(5,6,9,.88)', 14, C.silver); text(toastMsg.t, W / 2, 453, C.white, FONT, 'center'); }
  if (screen !== 'loading') { ctx.beginPath(); ctx.moveTo(mouse.x, mouse.y); ctx.lineTo(mouse.x + 16, mouse.y + 16); ctx.lineTo(mouse.x + 4, mouse.y + 20); ctx.closePath(); ctx.fillStyle = C.black; ctx.fill(); ctx.strokeStyle = C.white; ctx.lineWidth = 1; ctx.stroke(); }
}
function pos(e) {
  lastPointer = e.pointerId;
  if (document.body.classList.contains('landscape-fallback') && innerHeight > innerWidth) {
    mouse.x = e.clientY * W / innerHeight;
    mouse.y = (innerWidth - e.clientX) * H / innerWidth;
  } else {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * W / r.width;
    mouse.y = (e.clientY - r.top) * H / r.height;
  }
}
canvas.addEventListener('pointermove', (e) => { pos(e); if (makerSliderDrag) setMakerSlider(mouse.x); if (active === 'game' && cur) { cur.px = mouse.x - 80; cur.py = mouse.y - 84; cur.move && cur.move(cur.px, cur.py); } draw(); });
const gameUp = (e) => { pos(e); makerSliderDrag = null; if (gameDown) { gameDown = false; cur && cur.up && cur.up(mouse.x - 80, mouse.y - 84); } };
canvas.addEventListener('pointerup', gameUp); canvas.addEventListener('pointercancel', gameUp);
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault(); pos(e); if (screen === 'loading') return; getAC();
  for (let i = hits.length - 1; i >= modalFrom; i--) { const h = hits[i]; if (mouse.x >= h.x && mouse.x <= h.x + h.w && mouse.y >= h.y && mouse.y <= h.y + h.h) { h.fn(mouse.x, mouse.y); break; } }
  draw();
});
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (keyboardOpen) {
    if (e.key === 'Enter') { e.preventDefault(); finishTyping(); } else if (e.key === 'Backspace') { e.preventDefault(); draft = draft.slice(0, -1); draw(); } else if (e.key === 'Escape') { keyboardOpen = false; draw(); } else if (e.key.length === 1) { draft += e.key; draw(); }
    return;
  }
  if (screen === 'login') { if (e.key === 'Enter') doLogin(); else if (e.key === 'Backspace') { password = password.slice(0, -1); draw(); } else if (e.key.length === 1 && password.length < 20) { password += e.key; draw(); } return; }
  if (screen === 'desktop' && active === 'game' && cur) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (cur.over) { if (e.key === 'Enter' || e.key === ' ') cur.init(); return; }
    cur.held.add(e.key); cur.key && cur.key(e.key); draw(); return;
  }
  if (screen === 'desktop' && active === 'car_game' && !over && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); moveCar(e.key === 'ArrowLeft' ? -40 : 40); }
});
window.addEventListener('keyup', (e) => { cur && cur.held.delete(e.key); });
function animate(now) {
  const dt = Math.min(.05, (now - lastFrame) / 1000); lastFrame = now;
  if (screen === 'desktop' && active === 'game' && cur) { if (!cur.over) { try { cur.update(dt); } catch (e) { console.error(e); } } dirty = true; }
  if (screen === 'desktop' && active === 'car_game' && !over && now - lastTick > 650) {
    lastTick = now; obstacles.forEach((o) => (o.y += 12));
    if (obstacles.some((o) => o.y > 342 && o.y < 403 && Math.abs(o.x - carX) < 27)) { over = true; sound(110, .25, 'sine'); }
    obstacles = obstacles.filter((o) => o.y < 420); if (!obstacles.length) obstacles.push({ x: Math.floor(160 + Math.random() * 300), y: 190 }); dirty = true;
  }
  if (br.loading) dirty = true;
  if (toastMsg && now > toastMsg.until) { toastMsg = null; dirty = true; }
  if (dirty || screen === 'login' || screen === 'loading') { dirty = false; render(now); }
  requestAnimationFrame(animate);
}
function resizeCanvas() {
  syncOrientationFallback();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rotated = document.body.classList.contains('landscape-fallback') && innerHeight > innerWidth;
  const viewW = rotated ? innerHeight : innerWidth, viewH = rotated ? innerWidth : innerHeight;
  canvas.width = Math.max(1, Math.round(viewW * dpr)); canvas.height = Math.max(1, Math.round(viewH * dpr));
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); draw();
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas(); requestAnimationFrame(animate);
if (window.websim?.screenshotReady) window.websim.screenshotReady();
