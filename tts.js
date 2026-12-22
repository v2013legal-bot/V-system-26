// TTS caseiro em português do Brasil: síntese por formantes, sem dependências.
// Fluxo: texto → normalização → fonemas + tônica → trilhas de parâmetros → áudio.

export const SR = 22050;
const FRAME = 0.005; // 5 ms por quadro

/* ───────────── 1. Normalização do texto ───────────── */

const UNID = ["zero","um","dois","três","quatro","cinco","seis","sete","oito","nove","dez","onze","doze","treze","quatorze","quinze","dezesseis","dezessete","dezoito","dezenove"];
const DEZ = ["","","vinte","trinta","quarenta","cinquenta","sessenta","setenta","oitenta","noventa"];
const CENT = ["","cento","duzentos","trezentos","quatrocentos","quinhentos","seiscentos","setecentos","oitocentos","novecentos"];

function numero(n) {
  if (n < 20) return UNID[n];
  if (n < 100) return DEZ[Math.floor(n / 10)] + (n % 10 ? " e " + UNID[n % 10] : "");
  if (n === 100) return "cem";
  if (n < 1000) return CENT[Math.floor(n / 100)] + (n % 100 ? " e " + numero(n % 100) : "");
  for (const [v, sing, plur] of [[1e9, "bilhão", "bilhões"], [1e6, "milhão", "milhões"], [1e3, "mil", "mil"]]) {
    if (n >= v) {
      const q = Math.floor(n / v), r = n % v;
      const cabeca = v === 1e3 && q === 1 ? "mil" : numero(q) + " " + (q === 1 ? sing : plur);
      return cabeca + (r ? (r < 100 || r % 100 === 0 ? " e " : " ") + numero(r) : "");
    }
  }
  return "";
}

const porDigitos = (s) => [...s].map((d) => UNID[+d]).join(" ");
const inteiro = (s) => (s.length > 12 || (s.length > 1 && s[0] === "0")) ? porDigitos(s) : numero(Number(s));

const ABREV = { "sr.": "senhor", "sra.": "senhora", "dr.": "doutor", "dra.": "doutora", "prof.": "professor", "etc.": "etcétera.", "vc": "você", "vcs": "vocês", "tb": "também", "pq": "porque" };
const LETRAS = { a:"á", b:"bê", c:"cê", d:"dê", e:"é", f:"éfe", g:"gê", h:"agá", i:"i", j:"jóta", k:"cá", l:"éle", m:"ême", n:"êne", o:"ó", p:"pê", q:"quê", r:"érre", s:"ésse", t:"tê", u:"u", v:"vê", w:"dáblio", x:"xis", y:"ípsilon", z:"zê" };

function normalizar(texto) {
  let t = texto.normalize("NFC").toLowerCase();
  t = t.replace(/(^|\s)(sra?\.|dra?\.|prof\.|etc\.|vcs?|tb|pq)(?=\s|$|[,!?])/g, (_, a, b) => a + ABREV[b]);
  t = t.replace(/r\$\s*(\d[\d.]*)(?:,(\d{2}))?/g, (_, r, c) => {
    const reais = Number(r.replace(/\./g, ""));
    return `${numero(reais)} ${reais === 1 ? "real" : "reais"}` + (c && +c ? ` e ${numero(+c)} centavos` : "");
  });
  t = t.replace(/(\d)\.(?=\d{3}\b)/g, "$1");
  t = t.replace(/(\d+),(\d+)/g, (_, a, b) => `${inteiro(a)} vírgula ${inteiro(b)}`);
  t = t.replace(/\d+/g, (d) => ` ${inteiro(d)} `);
  return t.replace(/%/g, " por cento ").replace(/&/g, " e ").replace(/@/g, " arroba ")
    .replace(/\+/g, " mais ").replace(/=/g, " igual a ");
}

/* ───────────── 2. Grafemas → fonemas ───────────── */

const VOGAIS = "aáàâãeéêiíoóôõuúü";
const ehVogal = (c) => c !== "" && VOGAIS.includes(c);
const BASE = { á:"a", à:"a", â:"a", ã:"a", é:"e", ê:"e", í:"i", ó:"o", ô:"o", õ:"o", ú:"u", ü:"u" };
const ABERTAS = new Set("ela elas dela delas nela nelas aquela aquelas bela belo quero quer queres querem terra guerra festa resto certo certa perto nova novas novos hora horas agora fora embora escola bola porta nossa nosso posso pode podem logo volta metro reto teto selva verbo sete dez".split(" "));
const ATONAS = new Set("o a os as e de do da dos das em no na nos nas que se me te lhe por com pra pro um uma".split(" "));
const EXCECOES_X = { táxi:"ks", taxi:"ks", sexo:"ks", fixo:"ks", fixa:"ks", tóxico:"ks", anexo:"ks", reflexo:"ks", complexo:"ks", boxe:"ks", próximo:"s", próxima:"s", máximo:"s", máxima:"s", auxílio:"s", trouxe:"s" };

function palavraParaFonemas(p) {
  if (!/[aáàâãeéêiíoóôõuúüy]/.test(p)) {
    return [...p].flatMap((c) => LETRAS[c] ? palavraParaFonemas(LETRAS[c]) : []);
  }
  const f = [];
  const add = (ph, extra = {}) => f.push({ p: ph, ...extra });
  const c = [...p];
  const em = (i) => c[i] || "";

  for (let i = 0; i < c.length; i++) {
    const x = c[i], n = em(i + 1), n2 = em(i + 2), ant = em(i - 1);
    if (ehVogal(x)) {
      const base = BASE[x] || x;
      const ultimo = f[f.length - 1];
      const semi = ultimo?.v && !"íú".includes(x) &&
        ((("iu".includes(x)) && !(n === "n" && n2 === "h") && !("lrzmn".includes(n) && n !== "" && !ehVogal(n2))) ||
         (ultimo.til && "eo".includes(x)));
      if (semi) { add(base === "i" || base === "e" ? "j" : "w", { nasal: ultimo.nasal }); continue; }
      add(base, { v: true, acento: "áàâéêíóôú".includes(x) ? x : "", til: "ãõ".includes(x), nasal: "ãõ".includes(x) });
      continue;
    }
    switch (x) {
      case "b": case "d": case "f": case "p": case "t": case "v": case "k": add(x); break;
      case "ç": add("s"); break;
      case "c": if (n === "h") { add("S"); i++; } else add("eéêií".includes(n) && n ? "s" : "k"); break;
      case "g":
        if (n === "u" && "eéêií".includes(n2) && n2) { add("g"); i++; }
        else if (n === "u" && "aáoó".includes(n2) && n2) { add("g"); add("w"); i++; }
        else add("eéêií".includes(n) && n ? "Z" : "g");
        break;
      case "q": add("k"); if (n === "u" || n === "ü") { if (n === "ü" || "aáoó".includes(n2)) add("w"); i++; } break;
      case "j": add("Z"); break;
      case "h": break;
      case "l": if (n === "h") { add("L"); i++; } else if (ehVogal(n)) add("l"); else if (n === "l") break; else add("w"); break;
      case "m": case "n": {
        if (x === "n" && n === "h") { if (f.length && f[f.length - 1].v) f[f.length - 1].nasal = true; add("N"); i++; break; }
        if (ehVogal(n)) { add(x); break; }
        const v = f[f.length - 1];
        if (!v) { add(x); break; }
        v.nasal = true;
        const fim = i === c.length - 1 || (n === "s" && i === c.length - 2);
        if (fim && v.p === "a") add("w", { nasal: true });
        else if (fim && v.p === "e") add("j", { nasal: true });
        else if ("tdkgcq".includes(n) && n) add("n", { curto: true });
        break;
      }
      case "r": if (n === "r") { add("h"); i++; } else if (i === 0 || "lns".includes(ant)) add("h"); else add("r"); break;
      case "s":
        if (n === "s") { add("s"); i++; }
        else if (n === "h") { add("S"); i++; }
        else if (n === "c" && "eéêií".includes(n2)) { add("s"); i++; }
        else if (ehVogal(ant) && ehVogal(n)) add("z");
        else add("bdgvmn".includes(n) && n ? "z" : "s");
        break;
      case "z": add(i === c.length - 1 ? "s" : "z"); break;
      case "x": {
        const ex = EXCECOES_X[p];
        if (ex === "ks") { add("k"); add("s"); }
        else if (ex) add(ex);
        else if (i === 1 && ant === "e" && ehVogal(n)) add("z");
        else if (i === 0 || ehVogal(n) || n === "") add("S");
        else { add("s"); if (n === "c") i++; }
        break;
      }
      case "w": add("w"); break;
      case "y": add("i", { v: true }); break;
    }
  }

  const nuc = f.filter((s) => s.v);
  if (nuc.length) {
    let t = nuc.find((s) => s.acento) || nuc.find((s) => s.til);
    if (!t) { const paroxitona = /([aeo]s?|am|em|ens)$/.test(p); t = nuc[Math.max(0, nuc.length - (paroxitona ? 2 : 1))]; }
    if (!ATONAS.has(p)) t.tonica = true;
    for (const s of nuc) {
      if (s.nasal) continue;
      if (s.p === "e" && (s.acento === "é" || (s === t && (ABERTAS.has(p) || /el$/.test(p))))) s.p = "E";
      if (s.p === "o" && (s.acento === "ó" || (s === t && (ABERTAS.has(p) || /ol$/.test(p))))) s.p = "O";
    }
    const ult = nuc[nuc.length - 1];
    const finalAtona = !ult.tonica && !ult.acento && !ult.nasal && /[aeo]s?$/.test(p);
    if (finalAtona) { if (ult.p === "e") ult.p = "i"; else if (ult.p === "o") ult.p = "u"; else if (ult.p === "a") ult.p = "@"; }
  }
  for (let i = 0; i < f.length - 1; i++) if ((f[i].p === "t" || f[i].p === "d") && f[i + 1].p === "i") f[i].p = f[i].p === "t" ? "tS" : "dZ";
  if (p === "muito" || p === "muita") { f[1].nasal = true; f[2].nasal = true; }
  return f;
}

/* ───────────── 3. Tabela acústica ───────────── */

const VOG = { a:[750,1300,2500], "@":[600,1350,2500], E:[560,1800,2600], e:[400,2050,2650], i:[280,2250,2950], O:[590,950,2500], o:[430,850,2500], u:[310,800,2350], j:[290,2150,2850], w:[320,750,2350] };
const VOG_NASAL = { a:[580,1250,2500], "@":[580,1250,2500], e:[420,1950,2650], i:[300,2250,2950], o:[450,850,2500], u:[330,800,2350] };
const RUIDO = { s:[5800,1100,1,7800,1800,0.7,0], S:[2600,500,1,4200,1200,0.6,0], f:[1400,2500,0.12,7500,4000,0.2,0.12], p:[800,900,0.7,1600,1500,0.2,0.08], t:[3800,1200,0.7,6200,2000,0.6,0], k:[1800,350,1,3200,900,0.35,0] };
const SONORAS = { m:[[270,1000,2200],70,0.45,1], n:[[270,1550,2600],62,0.45,1], N:[[270,2100,2900],85,0.45,1], l:[[360,1150,2650],65,0.55,0], L:[[290,2050,2900],85,0.6,0] };
const FRIC = { f:["f",100,0.5,0,[300,1100,2200]], v:["f",75,0.3,1,[300,1100,2200]], s:["s",110,0.42,0,[300,1700,2600]], z:["s",85,0.24,1,[300,1700,2600]], S:["S",115,0.55,0,[300,1900,2500]], Z:["S",90,0.3,1,[300,1900,2500]] };
const OCLUS = { p:["p",0,[220,800,2200],0.55], b:["p",1,[220,800,2200],0.35], t:["t",0,[250,1750,2700],0.5], d:["t",1,[250,1750,2700],0.3], k:["k",0,[250,1800,2300],0.65], g:["k",1,[250,1800,2300],0.4] };

/* ───────────── 4. Prosódia e segmentos ───────────── */

function analisar(texto) {
  const tokens = normalizar(texto).match(/[a-zàáâãçéêíóôõúü]+|[.!?…]+|[,;:()\n—–]|\s-\s/g) || [];
  const frases = []; let palavras = [];
  const fechar = (pont) => { if (palavras.length) frases.push({ palavras, pont }); palavras = []; };
  for (const t of tokens) {
    if (/^[a-zàáâãçéêíóôõúü]+$/.test(t)) { const f = palavraParaFonemas(t); if (f.length) palavras.push(f); }
    else fechar(t.includes("?") ? "?" : t.includes("!") ? "!" : /[.…\n]/.test(t) ? "." : ",");
  }
  fechar("."); return frases;
}

function montarSegmentos(frases, cfg) {
  const segs = [], vel = cfg.speed;
  const seg = (ms, o = {}) => segs.push({ d:ms/1000/vel, F:null, av:0, ah:0, af:0, ruido:null, nas:0, f0:null, ...o });
  seg(40);
  for (const { palavras, pont } of frases) {
    const fones = palavras.flat(), tonicas = fones.filter((x) => x.tonica);
    const ultimaTonica = tonicas[tonicas.length - 1] || [...fones].reverse().find((x) => x.v), posTonica = fones.indexOf(ultimaTonica), vivo = pont === "!" ? 1.25 : 1;
    fones.forEach((fo, i) => {
      let tom = 1.1 - 0.2 * (i / Math.max(1, fones.length - 1)); if (fo.tonica) tom *= 1 + 0.11 * vivo;
      let tomFim = tom * (fo.tonica ? 0.95 : 1);
      if (fo === ultimaTonica) { if (pont === "?") { tom=1; tomFim=1.5; } else if (pont === ",") { tom=0.98; tomFim=1.14; } else if (pont === "!") { tom=1.42; tomFim=0.95; } else { tom=1.04; tomFim=0.82; } }
      else if (i > posTonica) { const k=i-posTonica; if (pont === "?") { tom=1.45-0.12*k; tomFim=tom-0.12; } else if (pont === ",") { tom=1.12; tomFim=1.12; } else { tom=0.82-0.03*k; tomFim=tom-0.06; } }
      if (pont === "!") { tom*=1.1; tomFim*=1.08; }
      const f0=[tom,tomFim], alonga=i>=posTonica&&pont!==","?1.2:1, ph=fo.p;
      if (fo.v || ph === "j" || ph === "w") {
        const baseF=(fo.nasal&&VOG_NASAL[ph])||VOG[ph], mix=cfg.referenceFormants?cfg.vowelMix:0, F=baseF.map((n,k)=>n*(1-mix)+(cfg.referenceFormants?.[k]||n)*mix); let ms=!fo.v?58:fo.tonica?145:"@iu".includes(ph)&&i===fones.length-1?72:88;
        if (fo.nasal&&fo.v) ms*=1.12; seg(ms*alonga,{F,av:fo.tonica?1:fo.v?0.8:0.72,nas:fo.nasal?0.75:0,f0});
      } else if (SONORAS[ph]) { const [F,ms,av,nas]=SONORAS[ph]; seg(fo.curto?38:ms*alonga,{F,av,nas,f0}); }
      else if (ph === "r") { seg(14,{F:[450,1500,2300],av:0.5,f0}); seg(22,{F:[420,1500,2200],av:0.12,f0}); seg(14,{F:[450,1500,2300],av:0.5,f0}); }
      else if (ph === "h") seg(85,{F:"prox",ah:0.55,f0});
      else if (FRIC[ph]) { const [r,ms,nivel,voz,F]=FRIC[ph]; seg(ms*alonga,{F,af:nivel,ruido:r,av:voz?0.38:0,f0}); }
      else if (OCLUS[ph]) { const [r,voz,F,nivel]=OCLUS[ph]; seg(voz?55:72,{F,av:voz?0.13:0,f0,barra:voz}); seg(ph==="k"||ph==="g"?25:12,{F,af:nivel,ruido:r,f0}); if(!voz)seg(ph==="k"?28:16,{F:"prox",ah:0.22,f0}); }
      else if (ph === "tS" || ph === "dZ") { const voz=ph==="dZ",F=[270,1900,2600]; seg(voz?45:58,{F,av:voz?0.13:0,f0,barra:voz}); seg(voz?45:68,{F,af:voz?0.35:0.55,ruido:"S",av:voz?0.25:0,f0}); }
    });
    seg(pont===","?190:380);
  }
  return segs;
}

/* ───────────── 5. Sintetizador ───────────── */

const limitar = (v,a,b) => Math.min(b,Math.max(a,Number.isFinite(v)?v:a));
function suavizar(arr,raio) { const out=new Float32Array(arr.length); for(let i=0;i<arr.length;i++){let s=0,n=0;for(let k=Math.max(0,i-raio);k<=Math.min(arr.length-1,i+raio);k++){s+=arr[k];n++;}out[i]=s/n;}return out; }
class Res { y1=0;y2=0;set(f,bw){this.c=-Math.exp(-2*Math.PI*bw/SR);this.b=2*Math.exp(-Math.PI*bw/SR)*Math.cos(2*Math.PI*Math.min(f,SR*0.45)/SR);this.a=1-this.b-this.c;}run(x){const y=this.a*x+this.b*this.y1+this.c*this.y2;this.y2=this.y1;this.y1=y;return y;} }
class AntiRes extends Res { run(x){const y=(x-this.b*this.y1-this.c*this.y2)/this.a;this.y2=this.y1;this.y1=x;return y;} }
class Banda { x1=0;x2=0;y1=0;y2=0;set(f,bw){const w=2*Math.PI*Math.min(f,SR*0.45)/SR,al=Math.sin(w)*bw/(2*f),a0=1+al;this.b0=al/a0;this.a1=-2*Math.cos(w)/a0;this.a2=(1-al)/a0;}run(x){const y=this.b0*(x-this.x2)-this.a1*this.y1-this.a2*this.y2;this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;return y;} }

export function sintetizar(texto, opcoes = {}) {
  const o={pitch:0,nasal:0.5,nasalFreq:280,speed:1,breath:0.1,body:0.45,timbre:0,formantQ:8,vibDepth:0,vibRate:5,...opcoes};
  const cfg={speed:limitar(o.speed||1,0.4,3),f0:112*2**(limitar(o.pitch,-36,36)/12),nasal:0.5+0.5*limitar(o.nasal,0,1),fnp:limitar(o.nasalFreq,200,1200),breath:limitar(o.breath,0,1),body:limitar(o.body,0,1),escala:limitar(1+o.timbre/1500,0.72,1.45),vowelMix:limitar(o.vowelMix ?? 0.72,0,1),referenceFormants:Array.isArray(o.referenceFormants)?o.referenceFormants:null,bw:limitar(Math.sqrt(8/Math.max(0.5,o.formantQ)),0.6,1.8),vib:limitar(o.vibDepth,0,40),vibHz:limitar(o.vibRate,0,15)};
  const frases=analisar(texto); if(!frases.length)return new Float32Array(0);
  const segs=montarSegmentos(frases,cfg); let prox=VOG["@"];
  for(let i=segs.length-1;i>=0;i--){if(Array.isArray(segs[i].F))prox=segs[i].F;else segs[i].F=prox;}
  const total=segs.reduce((s,x)=>s+x.d,0),N=Math.ceil(total/FRAME)+1,T={};
  for(const k of ["F1","F2","F3","av","ah","af","nas","f0","barra"])T[k]=new Float32Array(N);
  const ruidos=new Array(N).fill("s"); let ini=0,f0Ant=1.05;
  for(const s of segs){const a=Math.round(ini/FRAME),b=Math.min(N,Math.round((ini+s.d)/FRAME));for(let i=a;i<b;i++){const u=(i-a)/Math.max(1,b-a-1);T.F1[i]=s.F[0];T.F2[i]=s.F[1];T.F3[i]=s.F[2];T.av[i]=s.av;T.ah[i]=s.ah;T.af[i]=s.af;T.nas[i]=s.nas;T.barra[i]=s.barra?1:0;T.f0[i]=s.f0?(f0Ant=s.f0[0]+(s.f0[1]-s.f0[0])*u):f0Ant;if(s.ruido)ruidos[i]=s.ruido;}ini+=s.d;}
  for(const k of ["F1","F2","F3"])T[k]=suavizar(suavizar(T[k],3),2); T.av=suavizar(T.av,2);T.ah=suavizar(T.ah,1);T.nas=suavizar(T.nas,4);T.f0=suavizar(suavizar(T.f0,7),5);
  const out=new Float32Array(Math.ceil(total*SR)),r=[new Res(),new Res(),new Res(),new Res(),new Res()],rnp=new Res(),rnz=new AntiRes(),n1=new Banda(),n2=new Banda();
  r[3].set(3400*cfg.escala,250);r[4].set(4300*cfg.escala,350);
  let fase=0,jitter=1,shimmer=1,tilt=0,semente=22222,perfil=RUIDO.s;
  const rnd=()=>((semente=(semente*16807)%2147483647)/1073741823.5)-1,porQuadro=FRAME*SR,lp=1-Math.exp(-2*Math.PI*(2200+2000*(1-cfg.body))/SR);
  for(let i=0;i<out.length;i++){
    const pos=i/porQuadro,q=Math.min(N-2,Math.floor(pos)),u=Math.min(1,pos-q),v=(k)=>T[k][q]+(T[k][q+1]-T[k][q])*u;
    if(i%32===0){const barra=v("barra")>0.5,nas=v("nas")*cfg.nasal;r[0].set(barra?200:v("F1")*cfg.escala,(70+60*nas+(barra?100:0))*cfg.bw);r[1].set(v("F2")*cfg.escala,(90+80*nas)*cfg.bw);r[2].set(v("F3")*cfg.escala,(140+80*nas)*cfg.bw);rnp.set(cfg.fnp,100);rnz.set(cfg.fnp+230*nas,100);const novo=RUIDO[ruidos[Math.min(N-1,Math.round(pos))]];if(novo!==perfil||i===0){perfil=novo;n1.set(perfil[0],perfil[1]);n2.set(perfil[3],perfil[4]);}}
    const t=i/SR,f0=Math.max(40,cfg.f0*v("f0")*jitter+cfg.vib*Math.sin(2*Math.PI*cfg.vibHz*t));fase+=f0/SR;if(fase>=1){fase-=1;jitter=1+rnd()*0.008;shimmer=1+rnd()*0.04;}
    const Tp=0.42,Tn=0.16;let g=0;if(fase<Tp)g=(Tn/Tp)*Math.sin(Math.PI*fase/Tp);else if(fase<Tp+Tn)g=-Math.sin(Math.PI*(fase-Tp)/(2*Tn));tilt+=lp*(g-tilt);
    const ruido=rnd(),av=v("av"),ah=v("ah"),sopro=ruido*(fase<Tp+Tn?1:0.35)*(cfg.breath*0.09*av+ah*0.16);let y=tilt*av*shimmer+sopro;y=rnz.run(rnp.run(y));for(let k=4;k>=0;k--)y=r[k].run(y);
    const fric=n1.run(ruido)*perfil[2]+n2.run(ruido)*perfil[5]+ruido*perfil[6];out[i]=y+fric*v("af")*(T.av[q]>0.2?0.7+0.6*Math.max(0,tilt):1)*0.55;
  }
  let x1=0,y1=0,grave=0,ant=0,pico=0;
  for(let i=0;i<out.length;i++){const y=out[i]-x1+0.99*y1;x1=out[i];y1=y;grave+=0.09*(y-grave);out[i]=y+0.5*(y-ant)+grave*(cfg.body-0.4)*0.8;ant=y;pico=Math.max(pico,Math.abs(out[i]));}
  const ganho=pico>0?0.92/pico:0;for(let i=0;i<out.length;i++)out[i]*=ganho;return out;
}

export function paraWav(amostras,taxa=SR){
  const view=new DataView(new ArrayBuffer(44+amostras.length*2)),txt=(off,s)=>[...s].forEach((c,i)=>view.setUint8(off+i,c.charCodeAt(0)));
  txt(0,"RIFF");view.setUint32(4,36+amostras.length*2,true);txt(8,"WAVEfmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,taxa,true);view.setUint32(28,taxa*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);txt(36,"data");view.setUint32(40,amostras.length*2,true);
  amostras.forEach((s,i)=>view.setInt16(44+i*2,Math.max(-1,Math.min(1,s))*32767,true));return view.buffer;
}
