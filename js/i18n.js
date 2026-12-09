// =====================================================================
//  Idiomas (castellano / inglés) y apariencia (claro / oscuro / auto).
//  El código y los datos se escriben en castellano; en inglés se traduce
//  lo que se muestra: textos de pantalla, avisos, diálogos y PDF.
//  Los valores guardados (estados, tipos, listas de la Excel) no cambian.
// =====================================================================
import { EN, EN_PATRONES } from './i18n-en.js?v=1.0.0';

const K_IDIOMA = 'qmo_idioma', K_TEMA = 'qmo_tema';
const leer = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { } };

export const IDIOMAS = [{ k: 'es', n: 'Español' }, { k: 'en', n: 'English (US)' }];
let LANG = leer(K_IDIOMA, 'es') === 'en' ? 'en' : 'es';
export const idioma = () => LANG;
export function setIdioma(l) { LANG = l === 'en' ? 'en' : 'es'; guardar(K_IDIOMA, LANG); document.documentElement.lang = LANG; }

// ---------------------------------------------------------------- traducción
// Textos en mayúsculas (títulos de PDF): misma traducción en mayúsculas
const EN_MAY = Object.fromEntries(Object.entries(EN).map(([k, v]) => [k.toLocaleUpperCase('es'), v.toLocaleUpperCase('en')]));
const PAT = EN_PATRONES.map(([es, en]) => {
  const src = es.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d)\}/g, '(.+?)');
  const orden = [...es.matchAll(/\{(\d)\}/g)].map(m => Number(m[1]));
  return { re: new RegExp('^' + src + '$', 's'), en, orden };
});

export function tr(s) {
  if (LANG === 'es' || typeof s !== 'string' || !s) return s;
  const m0 = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const [, ini, txt, fin] = m0;
  if (!txt) return s;
  if (Object.prototype.hasOwnProperty.call(EN, txt)) return ini + EN[txt] + fin;
  if (Object.prototype.hasOwnProperty.call(EN_MAY, txt)) return ini + EN_MAY[txt] + fin;
  for (const p of PAT) {
    const m = txt.match(p.re);
    if (m) {
      const vals = {};
      p.orden.forEach((n, i) => { vals[n] = tr(m[i + 1]); });
      return ini + p.en.replace(/\{(\d)\}/g, (_, n) => vals[n] ?? '') + fin;
    }
  }
  return s;
}
// Para textos construidos en el código: tr(es) o, si se da, la versión inglesa
export const t2 = (es, en) => (LANG === 'en' ? en : es);

// ---------------------------------------------------------------- DOM
const ATRIBUTOS = ['placeholder', 'title', 'aria-label'];
function traducirNodo(n) {
  if (LANG === 'es') return;
  if (n.nodeType === 3) {
    const p = n.parentNode;
    if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.closest?.('.no-tr')) return;
    const v = tr(n.data);
    if (v !== n.data) {
      if (p.nodeName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', n.data);   // conserva el valor guardado
      n.data = v;
    }
    return;
  }
  if (n.nodeType !== 1) return;
  if (n.classList?.contains('no-tr')) return;
  for (const a of ATRIBUTOS) if (n.hasAttribute?.(a)) { const v = tr(n.getAttribute(a)); if (v !== n.getAttribute(a)) n.setAttribute(a, v); }
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let x = w.nextNode();
  while (x) {
    if (x.nodeType === 3) traducirNodo(x);
    else for (const a of ATRIBUTOS) if (x.hasAttribute(a)) { const v = tr(x.getAttribute(a)); if (v !== x.getAttribute(a)) x.setAttribute(a, v); }
    x = w.nextNode();
  }
}
export function iniciarTraduccion() {
  document.documentElement.lang = LANG;
  traducirNodo(document.body);
  new MutationObserver(ms => {
    if (LANG === 'es') return;
    for (const m of ms) {
      if (m.type === 'childList') m.addedNodes.forEach(traducirNodo);
      else if (m.type === 'characterData') traducirNodo(m.target);
      else if (m.type === 'attributes') traducirNodo(m.target);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
}

// ---------------------------------------------------------------- PDF
const trCelda = c => (typeof c === 'string' ? tr(c) : c && typeof c === 'object' && typeof c.content === 'string' ? { ...c, content: tr(c.content) } : c);
const trFilas = f => (Array.isArray(f) ? f.map(r => (Array.isArray(r) ? r.map(trCelda) : r)) : f);
export function envolverPDF(doc) {
  if (LANG === 'es') return doc;
  const tx = doc.text.bind(doc);
  doc.text = (t, ...r) => tx(Array.isArray(t) ? t.map(tr) : tr(t), ...r);
  const sp = doc.splitTextToSize.bind(doc);
  doc.splitTextToSize = (t, ...r) => sp(tr(t), ...r);
  if (typeof doc.autoTable === 'function') {
    const at = doc.autoTable.bind(doc);
    doc.autoTable = o => at({ ...o, head: trFilas(o.head), body: trFilas(o.body), foot: trFilas(o.foot) });
  }
  return doc;
}

// ---------------------------------------------------------------- apariencia
export const TEMAS = [{ k: 'claro', n: 'Claro' }, { k: 'oscuro', n: 'Oscuro' }, { k: 'auto', n: 'Automático (según el dispositivo)' }];
let TEMA = leer(K_TEMA, 'claro');
export const tema = () => TEMA;
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function aplicarTema() {
  const oscuro = TEMA === 'oscuro' || (TEMA === 'auto' && mq?.matches);
  document.documentElement.dataset.theme = oscuro ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', oscuro ? '#0F1B2B' : '#002C5F');
}
export function setTema(t) { TEMA = ['claro', 'oscuro', 'auto'].includes(t) ? t : 'claro'; guardar(K_TEMA, TEMA); aplicarTema(); }
mq?.addEventListener?.('change', aplicarTema);
aplicarTema();
