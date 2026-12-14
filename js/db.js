// =====================================================================
//  Capa de datos. Dos implementaciones con la misma interfaz:
//   - FirebaseDB : producción (Firebase Authentication + Cloud Firestore)
//   - DemoDB     : en memoria, para probar la app sin Firebase (?demo=1)
//  Solo se guardan: usuarios, planificación/estado de cada 5S,
//  plan de acciones y datos de envío. Las respuestas de los checklists,
//  las fotos y el registro diario NO se guardan (solo van en el PDF).
// =====================================================================
import { FIREBASE_CONFIG, DOMINIO_USUARIOS } from './config.js?v=1.2.0';
import { asigId, isoWeek, weeksInYear } from './utils.js?v=1.2.0';
import { GRUPOS_ROTACION } from './data.js?v=1.2.0';

const emailDe = u => `${u.trim().toLowerCase()}@${DOMINIO_USUARIOS}`;
export const usuarioValido = u => /^[a-z0-9._-]{3,30}$/.test(u);

export function firebaseConfigurado() {
  return FIREBASE_CONFIG.apiKey && !FIREBASE_CONFIG.apiKey.startsWith('PEGAR');
}

// ------------------------------------------------------------------ Firebase
export async function crearFirebaseDB() {
  const fb = await import('../lib/firebase.js');
  const app = fb.initializeApp(FIREBASE_CONFIG);
  const auth = fb.getAuth(app);
  const fs = fb.getFirestore(app);
  const col = n => fb.collection(fs, n);
  const ref = (n, id) => fb.doc(fs, n, id);
  const lista = async q => (await fb.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));

  async function perfil(uid) {
    const s = await fb.getDoc(ref('users', uid));
    return s.exists() ? { uid, ...s.data() } : null;
  }

  return {
    modo: 'firebase',
    onAuth(cb) {
      fb.onAuthStateChanged(auth, async user => {
        if (!user) return cb(null);
        try {
          const p = await perfil(user.uid);
          if (!p || p.activo === false) { await fb.signOut(auth); return cb(null, 'Usuario sin acceso o desactivado.'); }
          // Fecha del último inicio de sesión con contraseña (no cambia al renovar la sesión)
          const t = Date.parse(user.metadata?.lastSignInTime || '');
          p.ultimoLogin = Number.isFinite(t) ? new Date(t).toISOString() : null;
          cb(p);
        } catch (e) { cb(null, 'Sin permiso para leer el perfil: ' + e.message); }
      });
    },
    async login(usuario, pass) { await fb.signInWithEmailAndPassword(auth, emailDe(usuario), pass); },
    async logout() { await fb.signOut(auth); },
    async cambiarPassword(actual, nueva) {
      const u = auth.currentUser;
      await fb.reauthenticateWithCredential(u, fb.EmailAuthProvider.credential(u.email, actual));
      await fb.updatePassword(u, nueva);
    },
    async inicializado() {
      const s = await fb.getDoc(ref('config', 'init'));
      return s.exists();
    },
    async crearPrimerSupervisor({ nombre, usuario, pass }) {
      // Se crea con una instancia secundaria para que la app principal no
      // intente leer el perfil antes de que exista (condición de carrera).
      const sec = fb.initializeApp(FIREBASE_CONFIG, 'inicial-' + Date.now());
      try {
        const sa = fb.getAuth(sec), sfs = fb.getFirestore(sec);
        const cred = await fb.createUserWithEmailAndPassword(sa, emailDe(usuario), pass);
        const b = fb.writeBatch(sfs);
        b.set(fb.doc(sfs, 'users', cred.user.uid), { nombre, usuario: usuario.toLowerCase(), rol: 'supervisor', activo: true, telefono: '', email: '' });
        b.set(fb.doc(sfs, 'config', 'init'), { creado: new Date().toISOString(), por: cred.user.uid });
        await b.commit();
        await fb.signOut(sa);
      } finally { await fb.deleteApp(sec); }
      await fb.signInWithEmailAndPassword(auth, emailDe(usuario), pass);
    },
    async listarUsuarios() { return (await lista(col('users'))).map(u => ({ uid: u.id, ...u })); },
    async crearUsuario({ nombre, usuario, pass, rol, telefono, email }) {
      // App secundaria: crear la cuenta sin cerrar la sesión del supervisor.
      const sec = fb.initializeApp(FIREBASE_CONFIG, 'alta-' + Date.now());
      try {
        const sa = fb.getAuth(sec);
        const cred = await fb.createUserWithEmailAndPassword(sa, emailDe(usuario), pass);
        await fb.setDoc(ref('users', cred.user.uid), { nombre, usuario: usuario.toLowerCase(), rol, activo: true, telefono: telefono || '', email: email || '' });
        await fb.signOut(sa);
        // Si el usuario se volvió a crear (contraseña olvidada), se desactiva el perfil antiguo.
        const previos = await lista(fb.query(col('users'), fb.where('usuario', '==', usuario.toLowerCase())));
        for (const p of previos) if (p.id !== cred.user.uid) await fb.updateDoc(ref('users', p.id), { activo: false, reemplazado: true });
      } finally { await fb.deleteApp(sec); }
    },
    async actualizarUsuario(uid, datos) { await fb.updateDoc(ref('users', uid), datos); },
    async leerConfig() { const s = await fb.getDoc(ref('config', 'envio')); return s.exists() ? s.data() : {}; },
    async guardarConfig(d) { await fb.setDoc(ref('config', 'envio'), d, { merge: true }); },

    async asignacionesAnio(year) { return lista(fb.query(col('asignaciones'), fb.where('year', '==', year))); },
    async asignacionesUsuario(usuario) { return lista(fb.query(col('asignaciones'), fb.where('usuario', '==', usuario))); },
    async guardarAsignacion(a) { const id = asigId(a.year, a.week, a.zona); await fb.setDoc(ref('asignaciones', id), a, { merge: true }); return id; },
    async borrarAsignacion(id) { await fb.deleteDoc(ref('asignaciones', id)); },
    async completarAsignacion(id, datos) { await fb.updateDoc(ref('asignaciones', id), datos); },
    async guardarLote(asigs) {
      for (let i = 0; i < asigs.length; i += 400) {
        const b = fb.writeBatch(fs);
        asigs.slice(i, i + 400).forEach(a => b.set(ref('asignaciones', asigId(a.year, a.week, a.zona)), a, { merge: true }));
        await b.commit();
      }
    },

    async registrarRCA(r) { await fb.addDoc(col('rca'), r); },
    async listarAprendido() { return lista(col('rcaAprendido')); },
    async aprender(id, d) { await fb.setDoc(ref('rcaAprendido', id), d); },
    async borrarAprendido(id) { await fb.deleteDoc(ref('rcaAprendido', id)); },
    // ---- Permisos de trabajo TGT
    async crearPermiso(d) { return (await fb.addDoc(col('permisos'), d)).id; },
    async actualizarPermiso(id, d) { await fb.updateDoc(ref('permisos', id), d); },
    async leerPermiso(id) { const x = await fb.getDoc(ref('permisos', id)); return x.exists() ? { id, ...x.data() } : null; },
    async permisosUsuario(u) { return lista(fb.query(col('permisos'), fb.where('usuario', '==', u))); },
    async permisosAnio(y) { return lista(fb.query(col('permisos'), fb.where('fechaIni', '>=', `${y}-01-01`), fb.where('fechaIni', '<=', `${y}-12-31`))); },
    async borrarPermiso(id) { await fb.deleteDoc(ref('permisos', id)); },
    // ---- Almacén de repuestos (stock por transacción: artículo + movimiento a la vez)
    async almArticulos() { return lista(col('almacen')); },
    async almArticulo(id) { const x = await fb.getDoc(ref('almacen', id)); return x.exists() ? { id, ...x.data() } : null; },
    async almFotos(id) { return (await lista(fb.collection(fs, 'almacen', id, 'fotos'))).sort((a, b) => a.id.localeCompare(b.id)); },
    async almCrear(id, art, fotos = [], mov = null) {
      const rA = ref('almacen', id);
      await fb.runTransaction(fs, async tx => {
        if ((await tx.get(rA)).exists()) throw new Error(`Ya existe un artículo con el código ${art.codigo}`);
        tx.set(rA, art);
        fotos.forEach((f, i) => tx.set(fb.doc(fs, 'almacen', id, 'fotos', String(i + 1)), f));
        if (mov) tx.set(fb.doc(col('almacenMov')), mov);
      });
    },
    async almEditar(id, datos, fotos = null) {
      const b = fb.writeBatch(fs);
      b.update(ref('almacen', id), datos);
      if (fotos) {
        for (const f of await this.almFotos(id)) b.delete(fb.doc(fs, 'almacen', id, 'fotos', f.id));
        fotos.forEach((f, i) => b.set(fb.doc(fs, 'almacen', id, 'fotos', String(i + 1)), { data: f.data, w: f.w, h: f.h }));
      }
      await b.commit();
    },
    async almBorrar(id) {
      const b = fb.writeBatch(fs);
      for (const f of await this.almFotos(id)) b.delete(fb.doc(fs, 'almacen', id, 'fotos', f.id));
      b.delete(ref('almacenValor', id)); b.delete(ref('almacen', id));
      await b.commit();
    },
    async almValores() { return Object.fromEntries((await lista(col('almacenValor'))).map(v => [v.id, v])); },
    async almGuardarValor(id, d) { await fb.setDoc(ref('almacenValor', id), d, { merge: true }); },
    async almMovimientos({ articuloId, usuario, desde } = {}) {
      const q = articuloId ? fb.where('articuloId', '==', articuloId) : usuario ? fb.where('usuario', '==', usuario) : fb.where('fecha', '>=', desde || '2000-01-01');
      return lista(fb.query(col('almacenMov'), q));
    },
    // lineas: [{ id, cantidad, porQR }] · cab: { tipo, ot, equipo, obs, usuario, nombre, vale, motivo }
    async almRegistrar(lineas, cab) {
      return fb.runTransaction(fs, async tx => {
        const refs = lineas.map(l => ref('almacen', l.id));
        const docs = await Promise.all(refs.map(r => tx.get(r)));
        const ahora = new Date().toISOString(), err = [];
        const calc = docs.map((d, i) => {
          if (!d.exists()) { err.push(`${lineas[i].id}: no existe`); return null; }
          const a = d.data(), antes = Number(a.cantidad) || 0, signo = cab.tipo === 'salida' ? -1 : cab.tipo === 'ajuste' ? 0 : 1;
          const despues = cab.tipo === 'ajuste' ? Number(lineas[i].contado) : antes + signo * Number(lineas[i].cantidad);
          if (despues < 0) err.push(`${a.codigo}: stock ${antes} ${a.unidad || 'ud'}, se piden ${lineas[i].cantidad}`);
          return { a, antes, despues };
        });
        if (err.length) { const e = new Error('Stock insuficiente: ' + err.join(' · ')); e.code = 'stock'; throw e; }
        const ids = [];
        calc.forEach(({ a, antes, despues }, i) => {
          const rm = fb.doc(col('almacenMov')); ids.push(rm.id);
          const cant = cab.tipo === 'ajuste' ? Math.abs(despues - antes) : Number(lineas[i].cantidad);
          const upd = { cantidad: despues, ultMov: rm.id, actualizado: ahora };
          if (cab.tipo === 'ajuste') Object.assign(upd, { ultRecuento: ahora });
          tx.update(refs[i], upd);
          if (cab.tipo !== 'ajuste' || despues !== antes)
            tx.set(rm, { vale: cab.vale, tipo: cab.tipo, articuloId: lineas[i].id, codigo: a.codigo, descripcion: a.descripcion || '', ubicacion: a.ubicacion || '', unidad: a.unidad || 'ud',
              cantidad: cant, signo: despues >= antes ? 1 : -1, stockAntes: antes, stockDespues: despues, ot: cab.ot || '', equipo: cab.equipo || '', obs: cab.obs || '', motivo: cab.motivo || '',
              porQR: !!lineas[i].porQR, usuario: cab.usuario, nombre: cab.nombre, fecha: ahora });
        });
        return ids;
      });
    },
    async almAnular(m, motivo, quien) {
      const rA = ref('almacen', m.articuloId), rM = ref('almacenMov', m.id);
      await fb.runTransaction(fs, async tx => {
        const d = await tx.get(rA), x = await tx.get(rM);
        if (!x.exists()) throw new Error('El movimiento ya no existe');
        const ahora = new Date().toISOString(), rN = fb.doc(col('almacenMov'));
        if (d.exists()) {
          const antes = Number(d.data().cantidad) || 0, despues = antes - (m.signo || (m.tipo === 'salida' ? -1 : 1)) * Number(m.cantidad);
          tx.update(rA, { cantidad: despues, ultMov: rN.id, actualizado: ahora });
          tx.set(rN, { vale: m.vale, tipo: 'anulacion', articuloId: m.articuloId, codigo: m.codigo, descripcion: m.descripcion, ubicacion: m.ubicacion, unidad: m.unidad,
            cantidad: Number(m.cantidad), signo: despues >= antes ? 1 : -1, stockAntes: antes, stockDespues: despues, ot: m.ot, equipo: m.equipo, obs: `Anula ${m.tipo} de ${m.nombre} (${m.fecha.slice(0, 16).replace('T', ' ')})`,
            motivo, porQR: false, usuario: quien.usuario, nombre: quien.nombre, fecha: ahora });
        }
        tx.delete(rM);
      });
    },
    // ---- Solicitudes de material
    async leerListasSol() { const d = await fb.getDoc(ref('config', 'listasSolicitud')); return d.exists() ? d.data() : {}; },
    async crearSolicitud(sol, fotos) {
      const r = fb.doc(col('solicitudes'));
      await fb.setDoc(r, sol);
      for (const f of fotos) await fb.addDoc(fb.collection(fs, 'solicitudes', r.id, 'fotos'), f);
      return r.id;
    },
    async actualizarSolicitud(id, datos) { await fb.updateDoc(ref('solicitudes', id), datos); },
    async leerSolicitud(id) { const d = await fb.getDoc(ref('solicitudes', id)); return d.exists() ? { id, ...d.data() } : null; },
    async solicitudesUsuario(usuario) { return lista(fb.query(col('solicitudes'), fb.where('usuario', '==', usuario))); },
    async solicitudesPorEstado(estados) { return lista(fb.query(col('solicitudes'), fb.where('estado', 'in', estados))); },
    async todasSolicitudes() { return lista(col('solicitudes')); },
    // ---- Programación publicada desde la Excel y partes de turno
    async leerProgramacion(id) { const d = await fb.getDoc(ref('programacion', id)); return d.exists() ? { id, ...d.data() } : null; },
    async partesRango(desde, hasta) { return lista(fb.query(col('partes'), fb.where('fecha', '>=', desde), fb.where('fecha', '<=', hasta))); },
    async partesUsuario(usuario) { return lista(fb.query(col('partes'), fb.where('usuario', '==', usuario))); },
    async leerParte(id) { const d = await fb.getDoc(ref('partes', id)); return d.exists() ? { id, ...d.data() } : null; },
    async guardarParte(id, datos) { const { id: _x, ...resto } = datos; await fb.setDoc(ref('partes', id), resto); },
    async borrarParte(id) { await fb.deleteDoc(ref('partes', id)); },
    async partesAnterioresA(fecha) { return lista(fb.query(col('partes'), fb.where('fecha', '<', fecha))); },
    async fotosSolicitud(id) { return lista(fb.collection(fs, 'solicitudes', id, 'fotos')); },
    async borrarFotosSolicitud(id) {
      const l = await lista(fb.collection(fs, 'solicitudes', id, 'fotos'));
      for (const f of l) await fb.deleteDoc(fb.doc(fs, 'solicitudes', id, 'fotos', f.id));
      return l.length;
    },
    async listarRCA(year) { return lista(fb.query(col('rca'), fb.where('fecha', '>=', `${year}-01-01`), fb.where('fecha', '<=', `${year}-12-31`))); },
    async listarAcciones() { return lista(col('acciones')); },
    async guardarAccion(a) {
      const { id, ...d } = a;
      if (id) { await fb.setDoc(ref('acciones', id), d); return id; }
      return (await fb.addDoc(col('acciones'), d)).id;
    },
    async borrarAccion(id) { await fb.deleteDoc(ref('acciones', id)); },
    // ---- Registro diario Toledo (check lists Bactofugadora / Soplante)
    async checksRango(c, desde, hasta) { return lista(fb.query(col(c), fb.where('fecha', '>=', desde), fb.where('fecha', '<=', hasta))); },
    async leerCheck(c, id) { const d = await fb.getDoc(ref(c, id)); return d.exists() ? { id, ...d.data() } : null; },
    async guardarCheck(c, id, datos) { if (id) { await fb.setDoc(ref(c, id), datos, { merge: true }); return id; } return (await fb.addDoc(col(c), datos)).id; },
    async borrarCheck(c, id) { await fb.deleteDoc(ref(c, id)); },
  };
}

// ------------------------------------------------------------------ Demo
export function crearDemoDB() {
  const users = [
    { uid: 'u0', nombre: 'Supervisor Demo', usuario: 'supervisor', rol: 'supervisor', activo: true, telefono: '', email: '' },
    { uid: 'u1', nombre: 'Javier Lumbreras', usuario: 'jlumbreras', rol: 'tecnico', activo: true, codigoMaximo: 'AESJALU' },
    { uid: 'u2', nombre: 'Francisco Soriano', usuario: 'fsoriano', rol: 'tecnico', activo: true, codigoMaximo: 'AESFRSO' },
    { uid: 'u3', nombre: 'Rafael Nieto', usuario: 'rnieto', rol: 'tecnico', activo: true, codigoMaximo: 'AESRANI' },
    { uid: 'u4', nombre: 'David Ranea', usuario: 'dranea', rol: 'tecnico', activo: true, codigoMaximo: 'AESDARA' },
  ];
  const pass = { supervisor: 'demo', jlumbreras: 'demo', fsoriano: 'demo', rnieto: 'demo', dranea: 'demo' };
  const asig = new Map();
  let acciones = [
    { id: 'a1', item: 1, fechaApertura: '2026-11-10', problema: 'Bidón de aceite hidráulico por debajo de 1/4 (Zona 5)', solucion: 'Pedir reposición a almacén', quien: 'Francisco Soriano', fechaObjetivo: '2026-11-20', st: 'Cerrada', zona: 5 },
    { id: 'a2', item: 2, fechaApertura: '2026-11-24', problema: 'Estantería de tornillería sin identificar (Zona 1)', solucion: 'Etiquetar ubicaciones', quien: 'Rafael Nieto', fechaObjetivo: '2026-12-12', st: 'En curso', zona: 1 },
  ];
  let config = { email: '', whatsapp: '' };
  const sols = new Map(), fotosSol = new Map();
  sols.set('s1', { codigo: 'APP-261201-0915-A1B2', creado: '2026-12-01T09:15:00.000Z', usuario: 'fsoriano', tecnico: 'Francisco Soriano', prioridad: 'Alta',
    tipoSol: 'OT/ID', ot: '', otPendiente: true, tipoCompra: 'Correctivo', cc: '', equipo: 'LLENADORA', obs: 'Para el cambio de mañana',
    lineas: [{ descripcion: 'RODAMIENTO 6205-2RS C3', referencia: '6205-2RSH/C3', proveedor: 'SKF', cantidad: 2, unidad: 'UND', cantAlm: '', nFotos: 0 }],
    estado: 'pendiente', nFotos: 0 });
  // Más solicitudes de ejemplo (fechas relativas a hoy) para ver todos los estados
  {
    const hace = d => new Date(Date.now() - d * 864e5);
    const iso = d => hace(d).toISOString(), dmy = d => { const x = hace(d); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`; };
    const base = (cod, dias, desc, extra) => ({ codigo: cod, creado: iso(dias), usuario: 'jlumbreras', tecnico: 'Javier Lumbreras', prioridad: 'Media', tipoSol: 'OT/ID',
      ot: 'ES3250101', otPendiente: false, tipoCompra: 'Correctivo', cc: '', equipo: 'ENVASADORA', obs: '', nFotos: 0,
      lineas: [{ descripcion: desc, referencia: 'SIN REFERENCIA', proveedor: 'NO CONOCIDO', cantidad: 1, unidad: 'UND', cantAlm: '', nFotos: 0 }], ...extra });
    sols.set('s2', base('APP-261120-0800-B001', 13, 'CORREA DENTADA HTD 8M-1200', { estado: 'importada', cc: 'MANTENIMIENTO', validadoEn: iso(12),
      importado: { sol: ['SOL-01234'], en: iso(11) }, statusExcel: 'PEDIDO', plazo: dmy(-3), finalizado: false }));
    sols.set('s3', base('APP-261115-1000-B002', 18, 'SENSOR INDUCTIVO M12 PNP', { estado: 'importada', cc: 'MANTENIMIENTO', validadoEn: iso(17),
      importado: { sol: ['SOL-01210'], en: iso(16) }, statusExcel: 'ENTREGADO', entregaReal: dmy(3), finalizado: true, sincronizadoEn: iso(2) }));
    sols.set('s4', base('APP-261101-0900-B003', 32, 'MOTORREDUCTOR 0,37 KW', { estado: 'importada', cc: 'MANTENIMIENTO', validadoEn: iso(31),
      importado: { sol: ['SOL-01188'], en: iso(30) }, statusExcel: 'ENTREGADO', entregaReal: dmy(12), finalizado: true, sincronizadoEn: iso(12) }));
    sols.set('s5', base('APP-261122-1100-B004', 11, 'JUNTA TÓRICA 40X3 NBR', { estado: 'rechazada', motivo: 'Hay stock en almacén', validadoEn: iso(10) }));
    sols.set('s6', base('APP-261105-1200-B005', 28, 'FUSIBLE 10X38 4A', { estado: 'anulada', anuladoEn: iso(27) }));
  }
  // Registro diario Toledo de ejemplo: lecturas de esta semana hasta ayer
  const checks = { chkBacto: new Map(), chkSoplante: new Map() };
  {
    const f = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    for (let n = 6; n >= 1; n--) {
      checks.chkBacto.set('b' + n, { tipo: 'bacto', fecha: f(n), hora: '07:30', horas: 5120 + (6 - n) * 16, nivel: 'OK', aspecto: n === 3 ? 'TURBIO' : 'OK', obs: n === 3 ? 'Aceite algo turbio, vigilar' : '',
        usuario: 'jlumbreras', tecnico: 'Javier Lumbreras', creado: new Date().toISOString(), ...(n > 3 ? { importadoEn: new Date().toISOString() } : {}) });
      checks.chkSoplante.set('p' + n, { tipo: 'soplante', fecha: f(n), hora: '15:30', soplante: 'B', horas: 162 + (6 - n) * 10, ruido: 'OK', tImp: 60 + n / 2, tEje: 62.2 - n / 10, tPin: 61 - n / 10,
        pImp: 0.62, pAsp: -10, visual: 'OK', responsable: '217 (J.C)', obs: n === 2 ? 'Manómetro marca 0,1 bar por avería' : '', usuario: 'jlumbreras', tecnico: 'Javier Lumbreras', creado: new Date().toISOString() });
    }
  }
  // Almacén de ejemplo (modo demo)
  const alm = new Map(), almFotos = new Map(), almMov = new Map(); let almSeq = 0; const almVal = {};
  [['1A-11', 'R-0001', 'RODAMIENTO RÍGIDO DE BOLAS 6205-2RS', '6205-2RSH/C3', 8, 'ud', 4, 6.8, 'SKF'],
   ['1A-21', 'R-0002', 'RODAMIENTO RÍGIDO DE BOLAS 6206-2RS', '6206-2RSH', 3, 'ud', 4, 8.9, 'SKF'],
   ['1B-11', 'R-0010', 'CORREA DENTADA HTD 8M-1200-30', '8M-1200-30', 2, 'ud', 2, 41.5, 'Gates'],
   ['1B-12', 'R-0011', 'CORREA TRAPEZOIDAL SPA 1250', 'SPA1250', 4, 'ud', 2, 12.3, 'Optibelt'],
   ['1B-13', 'R-0012', 'CORREA TRAPEZOIDAL SPZ 1000', 'SPZ1000', 0, 'ud', 2, 9.75, 'Optibelt'],
   ['1B-21', 'R-0013', 'TENSOR DE CORREA SE 11', 'SE11', 1, 'ud', 1, 55, 'Rosta'],
   ['1B-31', 'R-0014', 'POLEA SPZ 2 CANALES D.100', 'SPZ100-2', 2, 'ud', 0, 23.4, ''],
   ['1C-11', 'E-0100', 'SENSOR INDUCTIVO M12 PNP NA', 'IFM IFS204', 5, 'ud', 3, 38.2, 'IFM'],
   ['1C-21', 'E-0101', 'FUSIBLE 10X38 4A gG', '10X38-4A', 20, 'ud', 10, 0.95, ''],
   ['1D-11', 'E-0102', 'CONTACTOR 3P 9A 24VDC', 'LC1D09BD', 2, 'ud', 1, 48.6, 'Schneider'],
   ['2A-11', 'N-0200', 'JUNTA TÓRICA 40X3 NBR', 'OR-40X3-NBR', 50, 'ud', 20, 0.35, ''],
   ['2A-12', 'N-0201', 'MANGUERA NEUMÁTICA PU 8X6 AZUL', 'PU8X6', 25, 'm', 10, 1.1, 'SMC'],
   ['2C-11', 'L-0300', 'GRASA LITIO EP2 400 G', 'EP2-400', 6, 'ud', 4, 7.2, ''],
  ].forEach(([ubicacion, codigo, descripcion, referencia, cantidad, unidad, stockMin, precio, proveedor], i) => {
    const id = codigo; alm.set(id, { codigo, descripcion, referencia, ubicacion, cantidad, unidad, stockMin, creadoPor: 'supervisor', creadoNombre: 'Supervisor Demo',
      creado: '2026-11-01T08:00:00.000Z', actualizado: '2026-11-01T08:00:00.000Z', ultRecuento: i % 3 ? '2026-11-01T08:00:00.000Z' : '' });
    almVal[id] = { precio, proveedor };
  });
  almMov.set('m' + (++almSeq), { vale: 'V-DEMO-1', tipo: 'salida', articuloId: 'R-0010', codigo: 'R-0010', descripcion: 'CORREA DENTADA HTD 8M-1200-30', ubicacion: '1B-11', unidad: 'ud',
    cantidad: 1, signo: -1, stockAntes: 3, stockDespues: 2, ot: 'ES3250101', equipo: 'ENVASADORA', obs: '', porQR: true, usuario: 'jlumbreras', nombre: 'Javier Lumbreras', fecha: new Date(Date.now() - 2 * 864e5).toISOString() });
  const permisos = new Map(); let permSeq = 0;
  const aprendido = new Map([['modo_cavitacion', { tipo: 'modo', texto: 'Cavitación', usuario: 'jlumbreras', nombre: 'Demo', creado: '2026-01-01T00:00:00Z' }]]);
  const rcas = [
    { rid: 'RCA-20261103-0815', nivel: 2, fecha: '2026-11-03', horas: 3.5, area: 'Envasadora', equipo: 'Envasadora', componente: 'Cinta de salida', modo: 'Desalineación', tecnico: 'David Ranea', usuario: 'dranea' },
    { rid: 'RCA+-20261117-2240', nivel: 3, fecha: '2026-11-17', horas: 9.25, area: 'Sala compresores', equipo: 'Compresor GA 55VSD+FF', componente: 'Rodamiento motor', modo: 'Sobrecalentamiento', tecnico: 'Rafael Nieto', usuario: 'rnieto' },
  ];
  let actual = null, cb = () => {};
  // Prueba del aviso de 30 días en modo demo: ?demo=1&caducada=1
  const forzarCaducada = new URLSearchParams(location.search).has('caducada');

  // Planificación de ejemplo: rotación de la Excel desde la semana 1 del año en curso.
  const { year, week } = isoWeek();
  const tecs = users.filter(u => u.rol === 'tecnico');
  for (let w = 1; w <= Math.min(weeksInYear(year), week + 4); w++) {
    GRUPOS_ROTACION.forEach((grupo, gi) => {
      const t = tecs[(gi + w - 1) % tecs.length];
      grupo.forEach(z => {
        const a = { year, week: w, zona: z, usuario: t.usuario, tecnico: t.nombre, estado: 'pendiente' };
        // Histórico simulado (determinista) para que las estadísticas muestren datos.
        if (w < week - 1) {
          const r = (w * 7 + z * 3) % 10;
          if (r === 0) a.estado = 'no_realizado';
          else Object.assign(a, { estado: 'realizado', fecha: `${year}-01-01`, realizadoPor: t.nombre, nok: r < 3 ? 2 : 0, nokAbiertos: r < 2 ? 1 : 0, scoreAuto: r < 2 ? 1 : 2 });
        }
        asig.set(asigId(year, w, z), a);
      });
    });
  }
  // Programación publicada (como la envía la macro PublicarApp) y partes de ejemplo
  const prog = new Map(), partes = new Map();
  {
    const f2 = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const lunes = off => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7); return d; };
    const descs = ['ENC-010_N2 - Preventivo mensual ENCAJADO - Formadora de cajas', 'LLE-200_N2 - Preventivo mensual LLENADORA - Conformadores',
      'SAL-110_N1 - Preventivo semanal SALADERO - Puente grúa', 'CAL-020_N2 - Preventivo mensual CALDERA VAPOR - Bombas', 'COM-055_N3 - Preventivo trimestral COMPRESORES - GA 55',
      'ENV-300_N2 - Preventivo mensual ENVASADORA - Baño María', 'DEP-010_N1 - Preventivo semanal DEPURADORA', 'FAB-390_N2 - Preventivo mensual FABRICACIÓN - Separador de moldes'];
    const codigos = ['AESJALU', 'AESFRSO', 'AESRANI', 'AESDARA'];
    [-1, 0, 1].forEach(off => {
      const l = lunes(off), { year: y, week: w } = isoWeek(l), hoyD = new Date();
      const ots = [];
      for (let i = 0; i < 12; i++) {
        const ini = new Date(l); ini.setDate(ini.getDate() + (i % 5)); ini.setHours(8 + (i % 3) * 2);
        const fin = new Date(ini); fin.setHours(ini.getHours() + 1, 30);
        const hecha = off < 0 ? i % 4 !== 3 : off === 0 ? (fin < hoyD && i % 3 !== 2) : false;
        ots.push({ ot: 'ES33' + String(23000 + off * 100 + i).padStart(5, '0'), desc: descs[i % descs.length], tec: codigos[i % 4], ini: `${f2(ini)} ${String(ini.getHours()).padStart(2, '0')}:00`,
          horas: 1.5, estado: hecha ? 'CLOSE' : 'APPR', fin: hecha ? `${f2(fin)} ${String(fin.getHours()).padStart(2, '0')}:30` : '',
          res: hecha ? 'Cumplida' : (off < 0 ? 'No realizada (pendiente)' : 'No realizada (pendiente)') });
      }
      if (off === 0) ots[1].res = 'Excluida: arrastrada';
      if (off >= 0) { ots[11].tec = ''; ots[11].desc = 'OT sin técnico en las asignaciones (demo)'; }
      const comp = ots.filter(o => !o.res.startsWith('Excluida')).length, cump = ots.filter(o => o.res === 'Cumplida').length;
      const fin = new Date(l); fin.setDate(fin.getDate() + 6);
      prog.set(`${y}-${String(w).padStart(2, '0')}`, { clave: y * 100 + w, anio: y, semana: w, desde: f2(l), hasta: f2(fin), estado: off < 0 ? 'CERRADA' : off === 0 ? 'EN CURSO' : 'A PROGRAMAR',
        cerrada: off < 0, kpi: { planificadas: 12, excluidas: 12 - comp, computables: comp, cumplidas: cump, enDia: Math.floor(cump / 2), enMes: cump, pct: comp ? cump / comp : 0 },
        ots, datosHasta: `${f2(new Date())} 08:00`, publicado: `${f2(new Date())} 08:05`, publicadoPor: 'supervisor' });
      if (off === 0) {
        // parte de hoy de Javier, planificado por el supervisor
        const hoyS = f2(new Date());
        const ayerD = new Date(); ayerD.setDate(ayerD.getDate() - 1); const ayerS = f2(ayerD);
        partes.set(`${ayerS}_fsoriano_tarde`, { fecha: ayerS, turno: 'Tarde', usuario: 'fsoriano', tecnico: 'Francisco Soriano', estado: 'entregado', creadoPor: 'Francisco Soriano',
          tareas: [
            { id: 'tf1', origen: 'tecnico', noPlan: true, ot: 'ES3329911', desc: 'Avería bomba de vacío envasadora L2 - cambio de rodamientos', horaIni: '16:00', horaFin: '21:30', estado: 'P', parada: '45', comentario: 'Falta montar el acoplamiento; rodamiento nuevo en la caja de la máquina', pasarA: 'jlumbreras', pasarANombre: 'Javier Lumbreras', notaPase: 'Rodamientos 6205 en la caja junto a la máquina. Consignar L2 con el encargado antes de abrir.' },
            { id: 'tf2', origen: 'tecnico', noPlan: true, ot: '', desc: 'Fuga de agua en manguera de limpieza saladero', horaIni: '21:30', horaFin: '22:00', estado: 'S', parada: '', comentario: 'Pendiente de racor 3/4' },
            { id: 'tf3', origen: 'tecnico', noPlan: true, ot: 'ES3329912', desc: 'Ajuste de sensor de cinta encajado', horaIni: '14:00', horaFin: '15:00', estado: 'F', parada: '', comentario: '' }],
          seguridad: { ok: true }, cambioTurno: '', actualizado: new Date().toISOString(), actualizadoPor: 'Francisco Soriano' });
        partes.set(`${hoyS}_jlumbreras_manana`, { fecha: hoyS, turno: 'Mañana', usuario: 'jlumbreras', tecnico: 'Javier Lumbreras', estado: 'planificado', creadoPor: 'Supervisor Demo',
          tareas: [
            { id: 't1', origen: 'fija', ot: '', desc: 'PREVENTIVOS', horaIni: '', horaFin: '', estado: '', parada: '', comentario: '' },
            { id: 't2', origen: 'fija', ot: '', desc: 'REGISTRO DIARIO (BACTOFUGADORA / SOPLANTE)', horaIni: '', horaFin: '', estado: '', parada: '', comentario: '' },
            { id: 't3', origen: 'plan', ot: ots[0].ot, desc: ots[0].desc, horaIni: '', horaFin: '', estado: '', parada: '', comentario: '' },
            { id: 't4', origen: 'plan', ot: ots[2].ot, desc: ots[2].desc, horaIni: '', horaFin: '', estado: 'F', parada: '', comentario: '' }],
          seguridad: { ok: false }, cambioTurno: '', actualizado: new Date().toISOString(), actualizadoPor: 'Supervisor Demo' });
      }
    });
  }
  const copia = o => JSON.parse(JSON.stringify(o));
  const delay = v => new Promise(r => setTimeout(() => r(v), 60));

  return {
    modo: 'demo',
    onAuth(f) {
      cb = f;
      if (forzarCaducada) actual = { ...users[1], ultimoLogin: new Date(Date.now() - 40 * 864e5).toISOString() };
      setTimeout(() => cb(actual), 0);
    },
    async login(u, p) {
      const us = users.find(x => x.usuario === u.trim().toLowerCase());
      if (!us || pass[us.usuario] !== p) throw { code: 'auth/invalid-credential' };
      if (us.activo === false) throw { code: 'auth/user-disabled' };
      actual = { ...us, ultimoLogin: new Date().toISOString() }; cb(copia(actual));
    },
    async logout() { actual = null; cb(null); },
    async cambiarPassword(a, n) { if (pass[actual.usuario] !== a) throw { code: 'auth/wrong-password' }; pass[actual.usuario] = n; },
    async inicializado() { return true; },
    async crearPrimerSupervisor() {},
    async listarUsuarios() { return delay(copia(users)); },
    async crearUsuario(d) {
      if (users.some(u => u.usuario === d.usuario)) throw { code: 'auth/email-already-in-use' };
      users.push({ uid: 'u' + Date.now(), nombre: d.nombre, usuario: d.usuario, rol: d.rol, activo: true, telefono: d.telefono || '', email: d.email || '' });
      pass[d.usuario] = d.pass;
    },
    async actualizarUsuario(uid, d) { Object.assign(users.find(u => u.uid === uid), d); },
    async leerConfig() { return copia(config); },
    async guardarConfig(d) { config = { ...config, ...d }; },
    async asignacionesAnio(y) { return delay([...asig.entries()].filter(([, a]) => a.year === y).map(([id, a]) => ({ id, ...copia(a) }))); },
    async asignacionesUsuario(u) { return delay([...asig.entries()].filter(([, a]) => a.usuario === u).map(([id, a]) => ({ id, ...copia(a) }))); },
    async guardarAsignacion(a) { const id = asigId(a.year, a.week, a.zona); asig.set(id, { ...(asig.get(id) || {}), ...copia(a) }); return id; },
    async borrarAsignacion(id) { asig.delete(id); },
    async completarAsignacion(id, d) { Object.assign(asig.get(id), copia(d)); },
    async guardarLote(l) { l.forEach(a => this.guardarAsignacion(a)); },
    async registrarRCA(r) { rcas.push(copia(r)); },
    async listarAprendido() { return delay([...aprendido.entries()].map(([id, a]) => ({ id, ...copia(a) }))); },
    async aprender(id, d) { aprendido.set(id, copia(d)); },
    async borrarAprendido(id) { aprendido.delete(id); },
    async crearPermiso(d) { const id = 'pt' + (++permSeq); permisos.set(id, copia(d)); return id; },
    async actualizarPermiso(id, d) { Object.assign(permisos.get(id), copia(d)); },
    async leerPermiso(id) { return delay(permisos.has(id) ? { id, ...copia(permisos.get(id)) } : null); },
    async permisosUsuario(u) { return delay([...permisos.entries()].filter(([, p]) => p.usuario === u).map(([id, p]) => ({ id, ...copia(p) }))); },
    async permisosAnio(y) { return delay([...permisos.entries()].filter(([, p]) => (p.fechaIni || '').startsWith(String(y))).map(([id, p]) => ({ id, ...copia(p) }))); },
    async borrarPermiso(id) { permisos.delete(id); },
    async almArticulos() { return delay([...alm.entries()].map(([id, a]) => ({ id, ...copia(a) }))); },
    async almArticulo(id) { return delay(alm.has(id) ? { id, ...copia(alm.get(id)) } : null); },
    async almFotos(id) { return delay(copia(almFotos.get(id) || []).map((f, i) => ({ id: String(i + 1), ...f }))); },
    async almCrear(id, art, fotos = [], mov = null) {
      if (alm.has(id)) throw new Error(`Ya existe un artículo con el código ${art.codigo}`);
      alm.set(id, copia(art)); almFotos.set(id, copia(fotos)); if (mov) almMov.set('m' + (++almSeq), copia(mov));
    },
    async almEditar(id, datos, fotos = null) { Object.assign(alm.get(id), copia(datos)); if (fotos) almFotos.set(id, copia(fotos.map(f => ({ data: f.data, w: f.w, h: f.h })))); },
    async almBorrar(id) { alm.delete(id); almFotos.delete(id); delete almVal[id]; },
    async almValores() { return delay(copia(almVal)); },
    async almGuardarValor(id, d) { almVal[id] = { ...(almVal[id] || {}), ...copia(d) }; },
    async almMovimientos({ articuloId, usuario, desde } = {}) {
      return delay([...almMov.entries()].map(([id, m]) => ({ id, ...copia(m) }))
        .filter(m => articuloId ? m.articuloId === articuloId : usuario ? m.usuario === usuario : m.fecha >= (desde || '2000')));
    },
    async almRegistrar(lineas, cab) {
      const ahora = new Date().toISOString(), err = [];
      const calc = lineas.map(l => { const a = alm.get(l.id); const antes = Number(a.cantidad) || 0;
        const despues = cab.tipo === 'ajuste' ? Number(l.contado) : antes + (cab.tipo === 'salida' ? -1 : 1) * Number(l.cantidad);
        if (despues < 0) err.push(`${a.codigo}: stock ${antes} ${a.unidad || 'ud'}, se piden ${l.cantidad}`); return { a, antes, despues }; });
      if (err.length) { const e = new Error('Stock insuficiente: ' + err.join(' · ')); e.code = 'stock'; throw e; }
      const ids = [];
      calc.forEach(({ a, antes, despues }, i) => {
        const id = 'm' + (++almSeq); ids.push(id);
        a.cantidad = despues; a.actualizado = ahora; if (cab.tipo === 'ajuste') a.ultRecuento = ahora;
        if (cab.tipo !== 'ajuste' || despues !== antes)
          almMov.set(id, { vale: cab.vale, tipo: cab.tipo, articuloId: lineas[i].id, codigo: a.codigo, descripcion: a.descripcion || '', ubicacion: a.ubicacion || '', unidad: a.unidad || 'ud',
            cantidad: cab.tipo === 'ajuste' ? Math.abs(despues - antes) : Number(lineas[i].cantidad), signo: despues >= antes ? 1 : -1, stockAntes: antes, stockDespues: despues,
            ot: cab.ot || '', equipo: cab.equipo || '', obs: cab.obs || '', motivo: cab.motivo || '', porQR: !!lineas[i].porQR, usuario: cab.usuario, nombre: cab.nombre, fecha: ahora });
      });
      return ids;
    },
    async almAnular(m, motivo, quien) {
      const a = alm.get(m.articuloId), ahora = new Date().toISOString();
      if (a) { const antes = a.cantidad, despues = antes - (m.signo || -1) * Number(m.cantidad); a.cantidad = despues;
        almMov.set('m' + (++almSeq), { ...copia(m), id: undefined, tipo: 'anulacion', signo: despues >= antes ? 1 : -1, stockAntes: antes, stockDespues: despues, motivo,
          obs: `Anula ${m.tipo} de ${m.nombre}`, porQR: false, usuario: quien.usuario, nombre: quien.nombre, fecha: ahora }); }
      almMov.delete(m.id);
    },
    async leerListasSol() { return {}; },
    async crearSolicitud(sol, fotos) { const id = 's' + Date.now(); sols.set(id, copia(sol)); fotosSol.set(id, copia(fotos)); return id; },
    async actualizarSolicitud(id, d) { Object.assign(sols.get(id), copia(d)); },
    async leerSolicitud(id) { return sols.has(id) ? { id, ...copia(sols.get(id)) } : null; },
    async solicitudesUsuario(u) { return delay([...sols.entries()].filter(([, s]) => s.usuario === u).map(([id, s]) => ({ id, ...copia(s) }))); },
    async solicitudesPorEstado(e) { return delay([...sols.entries()].filter(([, s]) => e.includes(s.estado)).map(([id, s]) => ({ id, ...copia(s) }))); },
    async todasSolicitudes() { return delay([...sols.entries()].map(([id, s]) => ({ id, ...copia(s) }))); },
    async leerProgramacion(id) { return delay(prog.has(id) ? { id, ...copia(prog.get(id)) } : null); },
    async partesRango(a, b) { return delay([...partes.entries()].filter(([, p]) => p.fecha >= a && p.fecha <= b).map(([id, p]) => ({ id, ...copia(p) }))); },
    async partesUsuario(u) { return delay([...partes.entries()].filter(([, p]) => p.usuario === u).map(([id, p]) => ({ id, ...copia(p) }))); },
    async leerParte(id) { return delay(partes.has(id) ? { id, ...copia(partes.get(id)) } : null); },
    async guardarParte(id, d) { const { id: _x, ...resto } = copia(d); partes.set(id, resto); },
    async borrarParte(id) { partes.delete(id); },
    async partesAnterioresA(f) { return delay([...partes.entries()].filter(([, p]) => p.fecha < f).map(([id, p]) => ({ id, ...copia(p) }))); },
    async fotosSolicitud(id) { return delay(copia(fotosSol.get(id) || [])); },
    async borrarFotosSolicitud(id) { const n = (fotosSol.get(id) || []).length; fotosSol.delete(id); return n; },
    async listarRCA(y) { return delay(copia(rcas.filter(r => (r.fecha || '').startsWith(String(y))))); },
    async listarAcciones() { return delay(copia(acciones)); },
    async guardarAccion(a) {
      if (a.id) { acciones = acciones.map(x => x.id === a.id ? copia(a) : x); return a.id; }
      const id = 'a' + Date.now(); acciones.push({ ...copia(a), id }); return id;
    },
    async borrarAccion(id) { acciones = acciones.filter(a => a.id !== id); },
    async checksRango(c, a, b) { return delay([...(checks[c] || new Map()).entries()].filter(([, r]) => r.fecha >= a && r.fecha <= b).map(([id, r]) => ({ id, ...copia(r) }))); },
    async leerCheck(c, id) { const r = (checks[c] || new Map()).get(id); return delay(r ? { id, ...copia(r) } : null); },
    async guardarCheck(c, id, d) { checks[c] ||= new Map(); const k = id || ('k' + Date.now()); checks[c].set(k, { ...(checks[c].get(k) || {}), ...copia(d) }); return k; },
    async borrarCheck(c, id) { checks[c]?.delete(id); },
  };
}

export function mensajeError(e) {
  const c = e?.code || '';
  const m = {
    'auth/invalid-credential': 'Usuario o contraseña incorrectos.',
    'auth/wrong-password': 'Contraseña incorrecta.',
    'auth/user-not-found': 'Usuario no encontrado.',
    'auth/user-disabled': 'Usuario desactivado.',
    'auth/email-already-in-use': 'Ese nombre de usuario ya existe.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/too-many-requests': 'Demasiados intentos. Espere unos minutos.',
    'auth/network-request-failed': 'Sin conexión a internet.',
    'permission-denied': 'Sin permiso para esta operación.',
  };
  return m[c] || e?.message || String(e);
}
