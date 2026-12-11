// =====================================================================
//  Códigos QR del almacén: generación (etiqueta PNG / hoja PDF) y lectura
//  con la cámara. El QR contiene la dirección de la app con el artículo:
//    https://…/#/almacen/qr/<id>
//  Leído con la cámara del móvil abre la app con el artículo cargado en un
//  movimiento; leído desde la app, añade el artículo al movimiento.
// =====================================================================
import qrcode from '../lib/qrcode.mjs?v=1.0.8';
import { h, toast } from './utils.js?v=1.0.8';

export const urlQR = id => `${location.origin}${location.pathname}#/almacen/qr/${encodeURIComponent(id)}`;
// Texto leído → id del artículo (acepta la URL completa o solo el código)
export function idDeQR(txt) {
  const s = String(txt || '').trim();
  const m = /#\/almacen\/qr\/([^/?#\s]+)/.exec(s);
  return m ? decodeURIComponent(m[1]) : s;
}

function matriz(texto) {
  const q = qrcode(0, 'M'); q.addData(texto, 'Byte'); q.make();
  const n = q.getModuleCount();
  return { n, en: (r, c) => q.isDark(r, c) };
}
export function qrCanvas(texto, tam = 300) {
  const { n, en } = matriz(texto), m = 4, cel = Math.floor(tam / (n + 2 * m)) || 1, lado = cel * (n + 2 * m);
  const cv = document.createElement('canvas'); cv.width = cv.height = lado;
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, lado, lado); x.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (en(r, c)) x.fillRect((c + m) * cel, (r + m) * cel, cel, cel);
  return cv;
}

// Etiqueta 70 × 37 mm (840 × 444 px ≈ 300 ppp): QR + código + ubicación + descripción
export function etiquetaCanvas(a, planta) {
  const W = 840, H = 444, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#ADAFAF'; x.lineWidth = 3; x.strokeRect(2, 2, W - 4, H - 4);
  const qr = qrCanvas(urlQR(a.id), 400);
  x.imageSmoothingEnabled = false; x.drawImage(qr, 16, (H - 400) / 2, 400, 400);
  const tx = 430, fuente = (tam, peso = 400) => `${peso} ${tam}px Calibri, "Segoe UI", Arial, sans-serif`;
  x.fillStyle = '#002C5F'; x.font = fuente(46, 700);
  x.fillText(ajustar(x, a.ubicacion || '—', W - tx - 20), tx, 82);
  x.fillStyle = '#00A35A'; x.font = fuente(30, 700);
  x.fillText(ajustar(x, a.codigo || '', W - tx - 20), tx, 130);
  x.fillStyle = '#262729'; x.font = fuente(27);
  lineas(x, a.descripcion || '', W - tx - 20, 3).forEach((l, i) => x.fillText(l, tx, 182 + i * 33));
  if (a.referencia) { x.fillStyle = '#4D4F53'; x.font = fuente(23); x.fillText(ajustar(x, 'Ref.: ' + a.referencia, W - tx - 20), tx, 300); }
  x.fillStyle = '#4D4F53'; x.font = fuente(20);
  x.fillText(ajustar(x, `Almacén ${planta} · Quant`, W - tx - 20), tx, H - 28);
  return cv;
}
function ajustar(x, t, w) { let s = String(t); while (s.length > 1 && x.measureText(s).width > w) s = s.slice(0, -2) + '…'; return s; }
function lineas(x, t, w, max) {
  const out = []; let l = '';
  for (const p of String(t).split(/\s+/)) { const pr = l ? l + ' ' + p : p; if (x.measureText(pr).width <= w || !l) l = pr; else { out.push(l); l = p; } }
  if (l) out.push(l);
  if (out.length > max) { out.length = max; out[max - 1] = ajustar(x, out[max - 1] + '…', w); }
  return out;
}
export const canvasAArchivo = (cv, nombre) => new Promise(ok => cv.toBlob(b => ok(new File([b], nombre, { type: 'image/png' })), 'image/png'));

// ---------------------------------------------------------------- LECTOR
let JSQR = null;
const cargarJsQR = () => window.jsQR ? Promise.resolve(window.jsQR) : (JSQR ||= new Promise((ok, mal) => {
  const s = document.createElement('script'); s.src = 'lib/jsQR.min.js'; s.onload = () => ok(window.jsQR); s.onerror = () => { JSQR = null; mal(new Error('No se pudo cargar el lector QR')); }; document.head.append(s);
}));

// Abre la cámara a pantalla completa; llama a alLeer(texto) con cada QR leído (continuo=true → sigue leyendo)
export async function escanearQR(alLeer, { continuo = false, titulo = 'Apunte al código QR de la gaveta' } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) { toast('Este navegador no permite usar la cámara', 'error'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }); }
  catch (e) { toast('No se pudo abrir la cámara: ' + (e.name === 'NotAllowedError' ? 'permiso denegado' : e.message), 'error', 6000); return; }
  const video = h('video', { playsinline: true, muted: true, class: 'qr-video' });
  video.setAttribute('playsinline', ''); video.srcObject = stream;
  const estado = h('div', { class: 'qr-estado' }, titulo);
  let activo = true, ultimo = '', ultimoT = 0;
  const cerrar = () => { activo = false; stream.getTracks().forEach(t => t.stop()); fondo.remove(); };
  const fondo = h('div', { class: 'qr-fondo' }, video, h('div', { class: 'qr-marco' }), estado,
    h('button', { type: 'button', class: 'btn-sec qr-cerrar', onclick: cerrar }, continuo ? 'Terminar' : 'Cancelar'));
  document.body.append(fondo);
  await video.play().catch(() => {});
  let detector = null;
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch { }
  const lib = detector ? null : await cargarJsQR().catch(e => { toast(e.message, 'error'); return null; });
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const bucle = async () => {
    if (!activo) return;
    try {
      let txt = null;
      if (video.readyState >= 2) {
        if (detector) { const r = await detector.detect(video); txt = r[0]?.rawValue || null; }
        else if (lib) {
          const k = Math.min(1, 640 / (video.videoWidth || 640)); cv.width = Math.round(video.videoWidth * k); cv.height = Math.round(video.videoHeight * k);
          cx.drawImage(video, 0, 0, cv.width, cv.height);
          txt = lib(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' })?.data || null;
        }
      }
      // El mismo QR solo se vuelve a contar si ha dejado de verse más de 2 s (evita sumar sin querer)
      const visto = txt && txt === ultimo && Date.now() - ultimoT < 2000;
      if (txt) ultimoT = Date.now();
      if (txt && !visto) {
        ultimo = txt;
        navigator.vibrate?.(80);
        const r = await alLeer(txt);
        estado.textContent = r || 'Leído';
        if (!continuo) return cerrar();
      }
    } catch (e) { console.warn(e); }
    setTimeout(bucle, 180);
  };
  bucle();
}
