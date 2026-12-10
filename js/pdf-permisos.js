// =====================================================================
//  PDF de los permisos de trabajo TGT. Se parte del PDF original del
//  cliente (permisos/TGT-HSE-0xx.pdf) y solo se escriben encima los datos,
//  las marcas y las firmas: el documento queda igual que el original.
//  Librería: pdf-lib (lib/pdf-lib.min.js, se descarga al primer uso).
// =====================================================================
import { camposDe, GASES } from './permisos-data.js?v=1.0.7';

const TINTA = [0.05, 0.15, 0.55];
const PAD = 2;
// Helvetica estándar (WinAnsi): se sustituyen los caracteres que no admite
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export const limpiarTxt = v => String(v ?? '').replace(/[≥]/g, '>=').replace(/[≤]/g, '<=').replace(/\r/g, '')
  .replace(/[^\n\t\x20-\xFF]/g, ch => WINANSI_EXTRA.includes(ch) ? ch : '');
const fFecha = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (v || ''); };

export async function rellenarPermiso(PDFLib, bytes, def, R, { excluir = [] } = {}) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.load(bytes);
  const page = pdf.getPages()[0];
  const H = page.getHeight();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const tinta = rgb(...TINTA);
  const d = R.d || {}, firmas = R.firmas || {};

  // ---- primitivas (coordenadas arriba-izquierda)
  function texto(box, valor, o = {}) {
    let s = limpiarTxt(valor).trim();
    if (!s) return;
    const [x0, y0, x1, y1] = box.b;
    const w = x1 - x0 - 2 * PAD, h = y1 - y0 - 2 * PAD;
    let size = Math.min(box.s || 9, Math.max(5, h * (box.ml ? 1 : 0.85)));
    const ml = box.ml;
    const partir = (sz) => {
      if (!ml) return [s.replace(/\s*\n\s*/g, ' · ')];
      const out = [];
      for (const par of s.split('\n')) {
        let linea = '';
        for (const pal of par.split(/\s+/)) {
          const prueba = linea ? linea + ' ' + pal : pal;
          if (font.widthOfTextAtSize(prueba, sz) <= w || !linea) linea = prueba; else { out.push(linea); linea = pal; }
        }
        out.push(linea);
      }
      return out;
    };
    let lineas = partir(size);
    const cabe = (ls, sz) => ls.length * sz * 1.15 <= h + 0.5 && ls.every(l => font.widthOfTextAtSize(l, sz) <= w + 0.5);
    while (size > 4.5 && !cabe(lineas, size)) { size -= 0.25; lineas = partir(size); }
    if (!cabe(lineas, size)) {  // último recurso: recortar
      const maxL = Math.max(1, Math.floor(h / (size * 1.15)));
      lineas = lineas.slice(0, maxL).map(l => { while (font.widthOfTextAtSize(l, size) > w && l.length > 1) l = l.slice(0, -2) + '…'; return l; });
    }
    const altoTot = lineas.length * size * 1.15;
    let y = ml ? y0 + PAD + size : y0 + (y1 - y0 - altoTot) / 2 + size * 0.95;
    if (ml && lineas.length * size * 1.15 < h) y = y0 + PAD + size;   // multilínea: desde arriba
    for (const l of lineas) {
      const tw = font.widthOfTextAtSize(l, size);
      const al = box.al || o.al || 'l';
      const x = al === 'c' ? x0 + (x1 - x0 - tw) / 2 : al === 'r' ? x1 - PAD - tw : x0 + PAD;
      page.drawText(l, { x, y: H - y + size * 0.18, size, font, color: tinta });
      y += size * 1.15;
    }
  }
  function cruz([cx, cy], r = 3.6) {
    const o = { thickness: 1.3, color: tinta };
    page.drawLine({ start: { x: cx - r, y: H - cy - r }, end: { x: cx + r, y: H - cy + r }, ...o });
    page.drawLine({ start: { x: cx - r, y: H - cy + r }, end: { x: cx + r, y: H - cy - r }, ...o });
  }
  function circulo([cx, cy]) { page.drawEllipse({ x: cx, y: H - cy, xScale: 10, yScale: 6, borderColor: tinta, borderWidth: 1.1 }); }
  async function imagen(box, dataUrl) {
    if (!dataUrl) return;
    const png = await pdf.embedPng(dataUrl);
    const [x0, y0, x1, y1] = box.b;
    const w = x1 - x0 - 2, h = y1 - y0 - 2;
    const k = Math.min(w / png.width, h / png.height);
    const iw = png.width * k, ih = png.height * k;
    page.drawImage(png, { x: x0 + 1 + (w - iw) / 2, y: H - (y0 + 1 + (h - ih) / 2) - ih, width: iw, height: ih });
  }

  // ---- campos
  for (const c of camposDe(def)) {
    if (!c.k || !c.pdf || excluir.includes(c.fase)) continue;
    const v = c.copia ? d[c.copia] : d[c.k];
    switch (c.tipo) {
      case 'txt': case 'area': texto(c.pdf, v); break;
      case 'fecha': texto(c.pdf, fFecha(v)); break;
      case 'hora': texto(c.pdf, v); break;
      case 'chk': if (v) cruz(c.pdf); break;
      case 'sn': case 'snna':
        if (!v) break;
        if (c.txtPdf) { texto(c.pdf, v === 'si' ? 'Sí' : v === 'no' ? 'No' : 'NA'); break; }
        if (c.pdf[v]) (c.circulo ? circulo : cruz)(c.pdf[v]);
        break;
      case 'chktxt': if (v && String(v).trim()) { cruz(c.pdf.x); texto(c.pdf.t, v); } break;
      case 'firma': case 'firmaDni':
        if (c.pdf.n) { texto(c.pdf.n, v); await imagen(c.pdf.f, firmas[c.k]); }
        else if (firmas[c.k]) {   // línea de firma sin casilla de nombre: nombre pequeño a la izquierda y firma a la derecha
          const [x0, y0, x1, y1] = c.pdf.f.b, xm = x0 + (x1 - x0) * 0.55;
          texto({ b: [x0 - 38, y0 + 9, xm, y1], s: 7, al: 'r' }, v);
          await imagen({ b: [xm, y0, x1, y1] }, firmas[c.k]);
        } else texto({ ...c.pdf.f, b: [c.pdf.f.b[0], c.pdf.f.b[1] + 9, c.pdf.f.b[2], c.pdf.f.b[3]] }, v);
        break;
      case 'firmaSola': await imagen(c.pdf.f, firmas[c.k]); break;
    }
  }
  // ---- mediciones de gases (espacio confinado)
  if (def.gas) {
    for (const [col, [xa, xb]] of Object.entries(def.gas.cols)) {
      GASES.forEach(([g], i) => {
        const v = d[`g_${col}_${g}`];
        if (v !== undefined && v !== '') { const [ya, yb] = def.gas.filas[i]; texto({ b: [xa, ya, xb, yb], al: 'c', s: 7.5 }, v); }
      });
    }
  }
  return pdf.save();
}
