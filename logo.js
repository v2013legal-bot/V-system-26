// Logo do WorldConnect1: planeta Terra, correntes douradas e mãos segurando.
function links(cx, cy, rx, ry, rot, n, back) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, s = Math.sin(t);
    if (back ? s >= 0 : s < 0) continue; // s<0 = parte da frente (y menor? usamos y = cy + ry*sin)
    const x = cx + rx * Math.cos(t), y = cy + ry * s;
    const ang = (Math.atan2(ry * Math.cos(t), -rx * Math.sin(t)) * 180) / Math.PI;
    const flat = i % 2 === 0;
    out.push(`<g transform="rotate(${rot} ${cx} ${cy}) translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})">` +
      (flat ? `<rect x="-7.5" y="-4.2" width="15" height="8.4" rx="4.2" fill="none" stroke="url(#gold)" stroke-width="3"/>`
            : `<rect x="-4.5" y="-3" width="9" height="6" rx="3" fill="none" stroke="url(#goldd)" stroke-width="2.4"/>`) + `</g>`);
  }
  return out.join('');
}
const hand = `
  <g stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M46 168 Q22 150 26 118" stroke="#8d5a3b" stroke-width="15"/><path d="M46 168 Q22 150 26 118" stroke="#f1c9a0" stroke-width="11"/>
    <path d="M56 174 Q34 160 38 126" stroke="#8d5a3b" stroke-width="15"/><path d="M56 174 Q34 160 38 126" stroke="#f1c9a0" stroke-width="11"/>
    <path d="M68 178 Q48 168 52 136" stroke="#8d5a3b" stroke-width="15"/><path d="M68 178 Q48 168 52 136" stroke="#f1c9a0" stroke-width="11"/>
    <path d="M80 180 Q62 174 66 148" stroke="#8d5a3b" stroke-width="14"/><path d="M80 180 Q62 174 66 148" stroke="#f1c9a0" stroke-width="10"/>
  </g>
  <path d="M40 176 Q70 200 112 188 L112 172 Q80 178 60 164 Z" fill="#f1c9a0" stroke="#8d5a3b" stroke-width="3" stroke-linejoin="round"/>`;
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 210">
<defs>
 <radialGradient id="ocean" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#7fd4ff"/><stop offset=".55" stop-color="#1e78d4"/><stop offset="1" stop-color="#0a2f7a"/></radialGradient>
 <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3a8"/><stop offset=".5" stop-color="#f2b705"/><stop offset="1" stop-color="#a86f00"/></linearGradient>
 <linearGradient id="goldd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6a700"/><stop offset="1" stop-color="#7a4b00"/></linearGradient>
 <clipPath id="gl"><circle cx="100" cy="88" r="56"/></clipPath>
</defs>
<g transform="translate(0 12)">
${links(100, 88, 70, 16, -22, 26, true)}${links(100, 88, 70, 16, 24, 26, true)}
<circle cx="100" cy="88" r="56" fill="url(#ocean)"/>
<g clip-path="url(#gl)" fill="#3fae4f" stroke="#237a34" stroke-width="1.5">
 <path d="M62 56 Q76 40 98 46 Q110 52 100 64 Q92 74 82 72 Q70 78 66 70 Q56 66 62 56Z"/>
 <path d="M104 86 Q122 80 132 94 Q138 112 124 128 Q114 136 108 124 Q100 108 104 86Z"/>
 <path d="M118 52 Q134 46 146 58 Q150 70 136 72 Q122 68 118 52Z"/>
 <path d="M56 104 Q68 98 76 108 Q74 124 62 128 Q54 118 56 104Z"/>
</g>
<ellipse cx="80" cy="64" rx="16" ry="9" fill="#fff" opacity=".22" transform="rotate(-30 80 64)"/>
<circle cx="100" cy="88" r="56" fill="none" stroke="#06255f" stroke-width="2"/>
${links(100, 88, 70, 16, -22, 26, false)}${links(100, 88, 70, 16, 24, 26, false)}
</g>
<g>${hand}</g>
<g transform="translate(200 0) scale(-1 1)">${hand}</g>
</svg>`;
