// =====================================================================
//  Ubicaciones del almacén y dibujo de localización.
//  Formato (pizarra de mantenimiento):  1B-11
//    1  = estantería (número)
//    B  = balda (letra; A arriba, E abajo)
//    11 = gaveta: 1er dígito = columna (de izquierda a derecha)
//                 2º dígito = altura dentro de la balda (1 abajo, 2 encima…)
// =====================================================================

export function parseUbic(txt) {
  const s = String(txt || '').toUpperCase().replace(/\s+/g, '').replace(/[–—_.]/g, '-');
  const m = /^(\d{1,3})([A-Z])-?(\d)(\d)$/.exec(s);
  if (!m) return null;
  const [, est, balda, col, niv] = m;
  return { est: Number(est), balda, col: Number(col), niv: Number(niv), txt: `${Number(est)}${balda}-${col}${niv}` };
}
export const normUbic = txt => parseUbic(txt)?.txt || String(txt || '').trim().toUpperCase();
export const textoUbic = u => u ? `Estantería ${u.est} · Balda ${u.balda} · Gaveta ${u.col}${u.niv} (columna ${u.col}, altura ${u.niv})` : '';
// Orden natural: estantería, balda, columna, altura
export const claveUbic = txt => { const u = parseUbic(txt); return u ? `${String(u.est).padStart(3, '0')}${u.balda}${u.col}${u.niv}` : 'zzz' + String(txt || ''); };

const escX = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// SVG con la estantería (balda resaltada) y la vista de la balda (gaveta resaltada).
// otras: ubicaciones de otros artículos (texto) para dibujar las gavetas existentes.
export function svgMapa(ubicTxt, otras = []) {
  const u = parseUbic(ubicTxt);
  if (!u) return `<svg viewBox="0 0 360 60" xmlns="http://www.w3.org/2000/svg" class="mapa-ubic"><text x="180" y="34" text-anchor="middle" font-size="13" fill="#4D4F53">Ubicación sin formato estándar (ej. 1B-11): ${escX(ubicTxt || '—')}</text></svg>`;
  const mismas = otras.map(parseUbic).filter(x => x && x.est === u.est);
  const ultLetra = Math.max(4, u.balda.charCodeAt(0) - 65, ...mismas.map(x => x.balda.charCodeAt(0) - 65));
  const baldas = Array.from({ length: ultLetra + 1 }, (_, i) => String.fromCharCode(65 + i));
  // gavetas conocidas de la balda + las necesarias para que la gaveta no "flote"
  const pos = new Map();
  const poner = (c, n, tipo) => { const k = `${c}${n}`; if (!pos.has(k) || tipo === 'obj') pos.set(k, { c, n, tipo }); };
  mismas.filter(x => x.balda === u.balda).forEach(x => poner(x.col, x.niv, 'otra'));
  for (let n = 1; n < u.niv; n++) poner(u.col, n, pos.has(`${u.col}${n}`) ? 'otra' : 'vacia');
  for (let c = 1; c < u.col; c++) if (![...pos.values()].some(p => p.c === c)) poner(c, 1, 'vacia');
  poner(u.col, u.niv, 'obj');
  const maxC = Math.max(...[...pos.values()].map(p => p.c)), maxN = Math.max(...[...pos.values()].map(p => p.n));

  const W = 360, H = 230;
  const ex = 14, ey = 30, ew = 118, eh = 180, fh = eh / baldas.length;
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="mapa-ubic" font-family="Calibri, Segoe UI, Arial, sans-serif">`;
  s += `<text x="${ex + ew / 2}" y="18" text-anchor="middle" font-size="13" font-weight="700" fill="#002C5F">Estantería ${u.est}</text>`;
  s += `<rect x="${ex}" y="${ey}" width="${ew}" height="${eh}" rx="4" fill="#fff" stroke="#002C5F" stroke-width="2"/>`;
  baldas.forEach((b, i) => {
    const y = ey + i * fh, sel = b === u.balda;
    if (sel) s += `<rect x="${ex + 2}" y="${y + 2}" width="${ew - 4}" height="${fh - 4}" rx="3" fill="#00C46B" opacity=".85"/>`;
    if (i) s += `<line x1="${ex}" y1="${y}" x2="${ex + ew}" y2="${y}" stroke="#002C5F" stroke-width="1.5"/>`;
    s += `<text x="${ex - 4}" y="${y + fh / 2 + 4}" text-anchor="end" font-size="11" font-weight="${sel ? 700 : 400}" fill="${sel ? '#00A35A' : '#4D4F53'}">${b}</text>`;
    if (sel) s += `<text x="${ex + ew / 2}" y="${y + fh / 2 + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">Balda ${b}</text>`;
  });
  // flecha
  const yb = ey + baldas.indexOf(u.balda) * fh + fh / 2;
  s += `<path d="M${ex + ew + 4} ${yb} C ${ex + ew + 30} ${yb}, ${ex + ew + 26} ${H - 60}, ${ex + ew + 50} ${H - 60}" fill="none" stroke="#2494A2" stroke-width="2" marker-end="url(#fl)"/>`;
  s += `<defs><marker id="fl" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#2494A2"/></marker></defs>`;
  // balda ampliada
  const bx = 196, by = 30, bw = W - bx - 10, bh = 180, suelo = by + bh - 10;
  const gw = Math.min(46, (bw - 10) / maxC), gh = Math.min(34, (bh - 40) / maxN);
  s += `<text x="${bx + bw / 2}" y="18" text-anchor="middle" font-size="13" font-weight="700" fill="#002C5F">Balda ${u.balda} · gavetas</text>`;
  s += `<line x1="${bx}" y1="${suelo}" x2="${bx + bw}" y2="${suelo}" stroke="#002C5F" stroke-width="2"/>`;
  for (const p of pos.values()) {
    const x = bx + 4 + (p.c - 1) * gw, y = suelo - p.n * gh, obj = p.tipo === 'obj';
    s += `<rect x="${x + 1}" y="${y + 1}" width="${gw - 2}" height="${gh - 2}" rx="4" fill="${obj ? '#00C46B' : '#fff'}" stroke="${obj ? '#007A43' : p.tipo === 'vacia' ? '#ADAFAF' : '#4D4F53'}" stroke-width="${obj ? 2.5 : 1.2}" ${p.tipo === 'vacia' ? 'stroke-dasharray="3 2"' : ''}/>`;
    s += `<text x="${x + gw / 2}" y="${y + gh / 2 + 4}" text-anchor="middle" font-size="${obj ? 13 : 11}" font-weight="${obj ? 700 : 400}" fill="${obj ? '#fff' : '#4D4F53'}">${p.c}${p.n}</text>`;
  }
  s += `<text x="${bx + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#002C5F">${u.txt}</text>`;
  return s + '</svg>';
}
