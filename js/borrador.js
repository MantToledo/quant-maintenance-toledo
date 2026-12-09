// =====================================================================
//  Borradores de formularios en curso (IndexedDB del propio móvil).
//  Objetivo: no perder lo rellenado si el sistema recarga la app
//  (pantalla bloqueada, cámara, falta de memoria, gesto de recarga).
//  Se borran al Finalizar, Cancelar, Borrar formulario, Cerrar sesión
//  o automáticamente pasadas CADUCIDAD_H horas. No se envían a ningún servidor.
// =====================================================================
const DB = 'quant-toledo', ST = 'borradores';
export const CADUCIDAD_H = 12;

let _db = null;
function abrir() {
  if (_db) return _db;
  _db = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('Sin IndexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return _db;
}
async function tx(modo, fn) {
  const db = await abrir();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, modo);
    const req = fn(t.objectStore(ST));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}

export async function guardarBorrador(clave, datos) {
  try { await tx('readwrite', s => s.put({ ts: Date.now(), datos }, clave)); } catch { /* sin almacenamiento: se sigue solo en memoria */ }
}
export async function leerBorrador(clave) {
  try {
    const v = await tx('readonly', s => s.get(clave));
    if (!v) return null;
    if (Date.now() - v.ts > CADUCIDAD_H * 3600e3) { await borrarBorrador(clave); return null; }
    return v.datos;
  } catch { return null; }
}
export async function borrarBorrador(clave) {
  try { await tx('readwrite', s => s.delete(clave)); } catch { }
}

// Guardado diferido para no escribir en cada pulsación de tecla.
const timers = {};
export function guardarDiferido(clave, obtener, ms = 600) {
  clearTimeout(timers[clave]);
  timers[clave] = setTimeout(() => guardarBorrador(clave, obtener()), ms);
}
export function cancelarDiferido(clave) { clearTimeout(timers[clave]); }
