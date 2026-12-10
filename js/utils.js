import { tr } from './i18n.js?v=1.0.5';
// Utilidades generales: semanas ISO, fechas, DOM, imágenes.

export function isoWeek(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);           // jueves de esa semana
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return { year, week };
}

export function weeksInYear(year) {
  // El 28 de diciembre siempre cae en la última semana ISO del año.
  return isoWeek(new Date(year, 11, 28)).week;
}

export function mondayOf(year, week) {
  const jan4 = new Date(year, 0, 4);
  const day = jan4.getDay() || 7;
  const monday = new Date(year, 0, 4 - day + 1);
  monday.setDate(monday.getDate() + (week - 1) * 7);
  return monday;
}

// Mes (0-11) al que se asigna una semana ISO: el mes de su jueves.
export function monthOfWeek(year, week) {
  const m = mondayOf(year, week);
  m.setDate(m.getDate() + 3);
  return m.getMonth();
}

export const weekKey = (y, w) => y * 100 + w;
export const pad2 = n => String(n).padStart(2, '0');
export const asigId = (y, w, z) => `${y}-W${pad2(w)}-Z${z}`;

export function fmtDate(d) {
  if (!d) return '';
  if (typeof d === 'string') d = new Date(d);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}
export function fmtDateTime(d) {
  if (!d) return '';
  if (typeof d === 'string') d = new Date(d);
  return `${fmtDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function rangoSemana(y, w) {
  const a = mondayOf(y, w); const b = new Date(a); b.setDate(b.getDate() + 6);
  return `${pad2(a.getDate())}/${pad2(a.getMonth() + 1)} – ${pad2(b.getDate())}/${pad2(b.getMonth() + 1)}`;
}
export const todayISO = () => {
  const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

// ------------------------------- DOM ---------------------------------
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function toast(msg, tipo = 'ok', ms = 3000) {
  const t = h('div', { class: `toast toast-${tipo}` }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

export function confirmar(msg) { return window.confirm(tr(msg)); }

// Reduce una foto de cámara a máx. 1280 px y JPEG 0,72 para que el PDF
// no supere el tamaño admitido por correo / WhatsApp.
export function comprimirFoto(file, max = 1280, calidad = 0.72) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve({ data: c.toDataURL('image/jpeg', calidad), w: c.width, h: c.height });
    };
    img.onerror = e => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

export function cargarImagen(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      resolve({ data: c.toDataURL('image/png'), w: c.width, h: c.height });
    };
    img.onerror = reject;
    img.src = src;
  });
}

export const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
