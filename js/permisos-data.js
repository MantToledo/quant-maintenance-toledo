// =====================================================================
//  Permisos de trabajo TGT (documentos registrados del cliente).
//  Cada permiso se rellena sobre su PDF original (carpeta permisos/):
//  la app solo escribe los datos encima, en las coordenadas indicadas.
//  Coordenadas en puntos PDF con origen ARRIBA-IZQUIERDA (como en pantalla).
//  fase: 'i' = antes de la intervención (PDF de inicio)
//        'm' = mediciones durante el trabajo (editable mientras está abierto)
//        'f' = finalización (PDF de finalización)
//        't' = cierre por cambio de turno (solo LOTO)
// =====================================================================

const B = (x0, y0, x1, y1, o = {}) => ({ b: [x0, y0, x1, y1], ...o });
const P = (x, y) => [x, y];
const filas = ys => ys.slice(0, -1).map((y, i) => [y, ys[i + 1]]);
const cy = ([a, b]) => (a + b) / 2;

// ---------------------------------------------------------------- CALIENTE
const CALIENTE = {
  id: 'caliente', codigo: 'TGT-HSE-002_1.0', archivo: 'permisos/TGT-HSE-002.pdf', corto: 'Trabajos en caliente', icono: '🔥', color: '#C00000',
  titulo: 'PERMISO DE TRABAJOS EN CALIENTE',
  finTexto: '5.- Medidas a verificar antes de dar por terminado el trabajo',
  secciones: [
    { t: null, fase: 'i', campos: [
      { k: 'fabrica', l: 'Fábrica', tipo: 'txt', req: true, def: 'planta', pdf: B(136, 85.9, 341.2, 99.2) },
      { k: 'fecha', l: 'Fecha', tipo: 'fecha', req: true, def: 'hoy', pdf: B(465.2, 85.9, 534, 99.2, { al: 'c' }) },
      { k: 'empresa', l: 'Empresa Contratada', tipo: 'txt', req: true, def: 'empresa', pdf: B(136, 99.2, 341.2, 112.9) },
      { k: 'horaIni', l: 'Hora comienzo', tipo: 'hora', req: true, def: 'ahora', pdf: B(465.2, 99.2, 534, 112.9, { al: 'c' }) },
      { k: 'subcontrata', l: 'Empresa Subcontratada', tipo: 'txt', pdf: B(136, 112.9, 341.2, 126.2) },
    ] },
    { t: '1.- LOCALIZACIÓN TRABAJO:', fase: 'i', campos: [
      { k: 'localizacion', l: '', tipo: 'area', req: true, pdf: B(50.5, 141.2, 534, 184.7, { ml: true, s: 10 }) },
    ] },
    { t: '2.- DESCRIPCIÓN DEL TRABAJO', fase: 'i', campos: [
      { k: 'descripcion', l: '', tipo: 'area', req: true, pdf: B(50.5, 199.4, 534, 243.2, { ml: true, s: 10 }) },
    ] },
    { t: '3.- EQUIPOS A UTILIZAR/MATERIALES:', fase: 'i', unoDe: ['eqElec', 'eqOxi', 'eqHerr', 'eqOtros'], campos: [
      { k: 'eqElec', l: 'Soldadura eléctrica', tipo: 'chk', pdf: P(198.6, 270.6) },
      { k: 'eqOxi', l: 'Soldadura oxiacetilénica/autógena', tipo: 'chk', pdf: P(198.6, 292.4) },
      { k: 'eqHerr', l: 'Herramientas eléctricas que producen chispas (radial, sierras, etc.)', tipo: 'chk', pdf: P(198.6, 314.2) },
      { k: 'eqOtros', l: 'Otros', tipo: 'chk', pdf: P(198.6, 336.1) },
      { k: 'eqOtrosTxt', l: 'Otros (especificar)', tipo: 'txt', si: 'eqOtros', pdf: B(208, 324, 534, 345) },
    ] },
    { t: '4.- MEDIDAS A VERIFICAR ANTES DEL COMIENZO DE LOS TRABAJOS:', fase: 'i', campos: [
      { k: 'taller', l: '¿Se puede realizar el trabajo en el taller de mantenimiento?', tipo: 'sn', req: true, nota: 'En caso afirmativo, llevar a la zona segura',
        pdf: { si: P(253.3, 368.2), no: P(275.5, 368.2) } },
      { tipo: 'info', l: '· Sectorización de la zona de trabajo en caso necesario' },
      { tipo: 'aviso', l: 'Si alguna de estas medidas no se cumple, NO se podrá dar la autorización' },
      { k: 'm1', l: 'Limpieza de la zona en la que se realizará el trabajo', tipo: 'chk', obligatorio: true, pdf: P(130.8, 411.7) },
      { k: 'm2', l: 'Eliminación de materiales combustibles y productos inflamables', tipo: 'chk', obligatorio: true, pdf: P(130.8, 426.7) },
      { k: 'm3', l: 'Protección de materiales combustibles que no se pueden trasladar (lonas, planchas metálicas o incombustibles)', tipo: 'chk', obligatorio: true, pdf: P(130.8, 441.7) },
      { k: 'm4', l: 'Humedecimiento o recubrimiento de suelos, paredes y techos combustibles', tipo: 'chk', obligatorio: true, pdf: P(130.8, 456.7) },
      { k: 'm5', l: 'Disponer de un extintor de incendio al alcance de la mano', tipo: 'chk', obligatorio: true, pdf: P(130.8, 471.7) },
      { k: 'm6', l: 'Los equipos de trabajo se encuentran en buenas condiciones de funcionamiento (cables eléctricos, gomas de los sopletes, válvulas de seguridad, etc.)', tipo: 'chk', obligatorio: true, pdf: P(130.8, 488.9) },
      { k: 'm7', l: "El trabajador lleva los EPI's:", tipo: 'chk', obligatorio: true, pdf: P(130.8, 506.0) },
      { tipo: 'sub', l: '· Soldadura:' },
      { k: 'epiCareta', l: 'Careta o gafas', tipo: 'chk', pdf: P(253.4, 520.1) },
      { k: 'epiGTerm', l: 'Guantes protección térmica', tipo: 'chk', pdf: P(436.9, 520.1) },
      { tipo: 'sub', l: '· Herramientas de corte o que generan chispa:' },
      { k: 'epiGafas', l: 'Gafas', tipo: 'chk', pdf: P(255.0, 536.0) },
      { k: 'epiGProt', l: 'Guantes de protección', tipo: 'chk', pdf: P(439.9, 535.5) },
      { k: 'otrasM', l: 'Otras (especificar)', tipo: 'chk', pdf: P(130.8, 566.0) },
      { k: 'otrasMTxt', l: 'Otras: ¿cuáles?', tipo: 'txt', si: 'otrasM', pdf: B(196, 559.6, 534, 572.6) },
    ] },
    { t: 'Firmas', fase: 'i', campos: [
      { k: 'fAutorizada', l: 'Persona autorizada', tipo: 'firma', req: true, def: 'yo', pdf: { n: B(50.5, 592.4, 193.9, 606), f: B(52, 606, 192.5, 657.5) } },
      { k: 'fRecurso', l: 'Persona que revisa las medidas preventivas (Recurso preventivo)', tipo: 'firma', req: true, pdf: { n: B(193.9, 592.4, 341.6, 606), f: B(195.5, 606, 340, 657.5) } },
      { k: 'fGerente', l: 'Gerente de Planta, Resp. de seguridad de Planta, Encargado o Resp. de Turno', tipo: 'firma', req: true, pdf: { n: B(341.6, 592.4, 534, 606), f: B(343, 606, 532.5, 657.5) } },
    ] },
    { t: '5.- MEDIDAS A VERIFICAR ANTES DE DAR POR TERMINADO EL TRABAJO:', fase: 'f', campos: [
      { k: 'areaOk', l: 'El área queda ordenada, limpia y no existen materiales incandescentes incontrolados', tipo: 'chk', req: true, pdf: P(345.0, 682.6) },
      { k: 'fRecursoFin', l: 'Persona que revisa las medidas preventivas (recurso preventivo)', tipo: 'firma', req: true, pdf: { n: B(50.5, 701.2, 200, 738.5, { ml: true }), f: B(200, 702, 340, 737.5) } },
      { k: 'horaFinTrab', l: 'Hora de finalización de trabajos', tipo: 'hora', req: true, def: 'ahora', pdf: B(341.6, 701.2, 534, 738.5, { al: 'c', s: 12 }) },
      { k: 'horaFin', l: 'Hora fin (cabecera)', tipo: 'hora', copia: 'horaFinTrab', oculto: true, pdf: B(465.2, 112.9, 534, 126.2, { al: 'c' }) },
    ] },
  ],
};

// ---------------------------------------------------------------- LOTO
const LOTO_SN = (k, l, y, o = {}) => ({ k, l, tipo: 'sn', req: true, pdf: { si: P(o.xs || 454.5, y), no: P(o.xn || 500.9, y) }, ...o.extra });
const LOTO_FIRMA = (pref, l, top, o = {}) => [
  { k: pref, l, tipo: 'firma', req: true, def: o.def, pdf: { f: B(197, top - 11, 288, top + 8.5) } },
  { k: pref + 'Fecha', l: 'Fecha', tipo: 'fecha', req: true, def: 'hoy', pdf: B(324, top - 4, 408, top + 8.5, { al: 'c' }) },
  { k: pref + 'Hora', l: 'Hora', tipo: 'hora', req: true, def: 'ahora', pdf: B(462, top - 4, 556, top + 8.5, { al: 'c' }) },
];
const LOTO = {
  id: 'loto', codigo: 'TGT-HSE-009_1.0', archivo: 'permisos/TGT-HSE-009.pdf', corto: 'LOTO · Bloqueo y etiquetado', icono: '🔒', color: '#FF9393',
  titulo: 'PERMISO DE TRABAJO - BLOQUEO Y ETIQUETADO (LOTO)', cambioTurno: true,
  finTexto: 'DESBLOQUEO',
  secciones: [
    { t: null, fase: 'i', campos: [
      { k: 'planta', l: 'Planta/ Obra', tipo: 'txt', req: true, def: 'planta', pdf: B(60, 66.1, 245.6, 86.3) },
      { k: 'area', l: 'Área/ Lugar', tipo: 'txt', req: true, pdf: B(288, 66.1, 541, 86.3) },
      { k: 'solicitante', l: 'Solicitante', tipo: 'txt', req: true, def: 'yo', pdf: B(54, 87, 245.6, 107.6) },
      { k: 'empSol', l: 'Empresa del solicitante', tipo: 'txt', req: true, def: 'empresa', pdf: B(326, 87, 541, 107.6) },
      { k: 'responsable', l: 'Responsable de ejecución', tipo: 'txt', req: true, pdf: B(104, 108.4, 245.6, 129) },
      { k: 'empResp', l: 'Empresa del Responsable de Ejecución', tipo: 'txt', req: true, def: 'empresa', pdf: B(376, 108.4, 541, 129) },
      { k: 'continuacion', l: '¿El permiso de trabajo se emite como continuación de un trabajo NO terminado?', tipo: 'sn', req: true, pdf: { si: P(455.8, 144.2), no: P(502.1, 144.2) } },
      { k: 'descripcion', l: 'Descripción del trabajo a realizar', tipo: 'area', req: true, pdf: B(16, 170, 541, 199.5, { ml: true }) },
      { k: 'eq1', l: 'Equipo/ Máquina 1 (nombre y referencia)', tipo: 'chktxt', req: true, pdf: { x: P(27.2, 206.9), t: B(17, 212, 186, 236.5, { ml: true }) } },
      { k: 'eq2', l: 'Equipo/ Máquina 2 (nombre y referencia)', tipo: 'chktxt', pdf: { x: P(195.3, 206.1), t: B(188, 212, 371.6, 236.5, { ml: true }) } },
      { k: 'eq3', l: 'Equipo/ Máquina 3 (nombre y referencia)', tipo: 'chktxt', pdf: { x: P(380.3, 207.5), t: B(374, 212, 540, 236.5, { ml: true }) } },
    ] },
    { t: 'BLOQUEO', banda: '#FF9393', txtBanda: '#000', fase: 'i', todasSi: true, campos: [
      LOTO_SN('b1', '1. ¿Se ha informado a todas las personas interesadas de la actividad que se va a llevar a cabo? (operarios, supervisores, encargados, contratas…)', 266.4, { xs: 455.2, xn: 501.5 }),
      LOTO_SN('b2', '2. ¿Se ha apagado todos los equipos sobre los que se va a trabajar utilizando el procedimiento normal?', 292.4),
      LOTO_SN('b3', '3. ¿Se han desactivado los interruptores, válvulas u otros dispositivos aislantes de energía de manera que todas las fuentes de energía (eléctricas, mecánicas, hidráulicas, o neumáticas) estén desconectadas o aisladas del equipo?', 320.5, { xs: 453.9, xn: 500.2 }),
      { k: 'b4', l: '4. Para equipos con acumuladores de energía (acumuladores eléctricos o hidráulicos, pulmones de aire comprimido, etc…), ¿se ha disipado la energía?', tipo: 'sn', req: true, na: 'b4na',
        pdf: { si: P(453.9, 357.0), no: P(500.2, 357.0) } },
      { k: 'b4na', l: 'Si no procede, marque esta casilla', tipo: 'chk', oculto: true, pdf: P(417.0, 367.8) },
      LOTO_SN('b5', '5. ¿Ha colocado cada trabajador que va a intervenir su(s) candado(s) y etiqueta roja(s) personal(es)?', 388.5),
      LOTO_SN('b6', '6. ¿Se ha comprobado que no se puede poner en marcha el/los equipo(s)?', 408.7),
      { tipo: 'info', l: 'Los aparatos arriba indicados han sido puestos seguros de acuerdo con la instrucción Técnica Bloqueo y Etiquetado (LOTO).' },
      ...LOTO_FIRMA('fSol', 'Firmado Solicitante', 452.2, { def: 'solicitante' }),
      ...LOTO_FIRMA('fResp', 'Firmado Responsable de ejecución', 471.0, { def: 'responsable' }),
      ...LOTO_FIRMA('fAut', 'Firmado Autorizante (Responsable de área)', 489.1),
    ] },
    { t: 'Cierre de permiso de trabajo por cambio de turno:', fase: 't', campos: [
      { tipo: 'info', l: 'Los trabajos NO han terminado, se cierra el permiso de trabajo por cambio de turno. El turno de trabajo entrante solicitará un nuevo permiso de trabajo, marcando en la casilla correspondiente que es continuación de un trabajo no terminado.' },
      ...LOTO_FIRMA('fTurno', 'Firmado Autorizante (Responsable de área)', 550.1),
    ] },
    { t: 'DESBLOQUEO', banda: '#B5E6A2', txtBanda: '#000', fase: 'f', todasSi: true, campos: [
      LOTO_SN('d1', '1. ¿Se ha inspeccionado la zona de trabajo para asegurarse que los componentes de la máquina/equipo se encuentran listos para operar y que no hay nadie en posición de riesgo frente a la máquina/equipo?', 587.0),
      LOTO_SN('d2', '2. ¿Se ha notificado a los trabajadores afectados que se procederá a desbloquear el equipo?', 613.7, { xs: 455.2, xn: 501.5 }),
      LOTO_SN('d3', '3. ¿Los dispositivos de bloqueo y las tarjetas de advertencia de cada dispositivo de aislamiento han sido retirados por la(s) persona(s) que los colocaron?', 637.5, { xs: 455.2, xn: 501.5 }),
      LOTO_SN('d4', '4. ¿Se han accionado los interruptores correspondientes para energizar el equipo? (ON)', 663.6),
      LOTO_SN('d5', '5. ¿Finalizado el desbloqueo, se ha comprobado que los equipos operan de forma correcta?', 681.8, { xs: 453.9, xn: 500.2 }),
      { tipo: 'info', l: 'Los aparatos arriba indicados han sido puestos seguros de acuerdo con la instrucción Técnica Bloqueo y Etiquetado (LOTO).' },
      ...LOTO_FIRMA('fdSol', 'Firmado Solicitante', 727.7, { def: 'solicitante' }),
      ...LOTO_FIRMA('fdResp', 'Firmado Responsable de ejecución', 747.1, { def: 'responsable' }),
      ...LOTO_FIRMA('fdAut', 'Firmado Autorizante (Responsable de área)', 765.8, { def: 'fAut' }),
    ] },
  ],
};

// ---------------------------------------------------------------- ALTURA
const A_FILAS = filas([367.9, 385.4, 411.9, 438.1, 455.6, 476.6, 494.2, 515.9, 547.1]);
const G_FILAS = filas([593.0, 612.6, 633.6, 659.6, 680.6, 701.4, 721.9, 739.9, 762.9]);
const snna = (k, l, fila, cols, o = {}) => ({ k, l, tipo: 'snna', req: true, ...o, pdf: { si: P(cols[0], cy(fila)), no: P(cols[1], cy(fila)), na: P(cols[2], cy(fila)) } });
const COL_AND = [139.05, 155.55, 172.55], COL_ESC = [331.5, 347.6, 363.0], COL_ELE = [523.0, 544.1, 565.25], COL_GEN = [297.4, 314.4, 331.45];
const A_FIRMA = (pref, l, y0, y1, xn, o = {}) => [
  { k: pref, l, tipo: 'firma', req: true, def: o.def, pdf: { n: B(xn, y0 + 6, xn + 150, y1), f: B(xn + 150, y0 + 1, 446, y1 - 1) } },
  { k: pref + 'Fecha', l: 'Fecha', tipo: 'fecha', req: true, def: 'hoy', pdf: B(466, y0 + 5, 511.9, y1, { al: 'c' }) },
  { k: pref + 'Hora', l: 'Hora', tipo: 'hora', req: true, def: 'ahora', pdf: B(528, y0 + 5, 576, y1, { al: 'c' }) },
];
const PERS = (i, y0, y1) => [
  { k: `p${i}Nombre`, l: 'Nombre y apellidos', tipo: 'txt', req: i === 1, pdf: B(20.6, y0, 147, y1) },
  { k: `p${i}Dni`, l: 'DNI/NIE', tipo: 'txt', req: i === 1, pdf: B(147, y0, 288.9, y1, { al: 'c' }) },
  { k: `p${i}Firma`, l: 'Firma (certifico que estoy en adecuadas condiciones de salud…)', tipo: 'firmaSola', pdf: { f: B(292, y0 + 1, 509, y1 - 1) } },
  { k: `p${i}Doc`, l: '¿Se han enviado las documentaciones a la plataforma de seguridad?', tipo: 'sn', req: i === 1, pdf: { si: P(533.0, (y0 + y1) / 2), no: P(565.2, (y0 + y1) / 2) } },
];
const ALTURA = {
  id: 'altura', codigo: 'TGT-HSE-010_1.0', archivo: 'permisos/TGT-HSE-010.pdf', corto: 'Trabajos en altura', icono: '🪜', color: '#C00000',
  titulo: 'PERMISO DE TRABAJO - TRABAJOS EN ALTURA', sinFin: true,
  secciones: [
    { t: null, fase: 'i', campos: [
      { k: 'planta', l: 'Planta/ Obra', tipo: 'txt', req: true, def: 'planta', pdf: B(57, 70.9, 354, 88) },
      { k: 'area', l: 'Área/ Lugar', tipo: 'txt', req: true, pdf: B(388, 70.9, 576, 88) },
      ...A_FIRMA('fSol', 'Nombre, apellido y firma del Solicitante', 88.0, 108.6, 131, { def: 'yo' }),
      ...A_FIRMA('fResp', 'Nombre, apellido y firma del Responsable de ejecución', 108.6, 128.9, 168),
      ...A_FIRMA('fAut', 'Nombre, apellido y firma del Autorizante (Responsable de área)', 128.9, 149.4, 190),
      { k: 'descripcion', l: 'Descripción del trabajo a realizar (indicar las herramientas a utilizar)', tipo: 'area', req: true, pdf: B(21, 158.6, 576, 180, { ml: true }) },
    ] },
    { t: 'PERSONAL ENCARGADO DE EJECUTAR EL TRABAJO', fase: 'i', nota: 'FIRMA: Certifico que estoy en adecuadas condiciones de salud, cuento con las herramientas, conozco los riesgos y normas de seguridad y me comprometo a cumplirlas durante todo el desarrollo del trabajo. HE ENTENDIDO CLARAMENTE EL ALCANCE, RIESGOS Y PRECAUCIONES DEL TRABAJO Y VELARÉ POR EL CUMPLIMIENTO POR PARTE DEL EQUIPO EJECUTOR.',
      grupos: [['Persona 1', 'p1'], ['Persona 2', 'p2']],
      campos: [...PERS(1, 238.4, 260.1), ...PERS(2, 260.1, 285.5)] },
    { t: 'OTROS PERMISOS REQUERIDOS', fase: 'i', campos: [
      { k: 'opConf', l: 'Espacio confinados', tipo: 'chk', pdf: P(155.1, 297.6) },
      { k: 'opElec', l: 'Trabajos con electricidad', tipo: 'chk', pdf: P(374.8, 297.6) },
      { k: 'opCal', l: 'Trabajos en caliente', tipo: 'chk', pdf: P(155.1, 309.2) },
      { k: 'opIzaje', l: 'Izaje de cargas', tipo: 'chk', pdf: P(374.8, 309.2) },
      { k: 'opOtro', l: 'OTRO: ¿Cuál?', tipo: 'txt', pdf: B(462, 302.5, 562, 313.5, { al: 'c' }) },
    ] },
    { t: 'LISTA DE VERIFICACIÓN POR SISTEMA DE ACCESO', fase: 'i', unoDe: ['acEsc', 'acColg', 'acAnd', 'acElev', 'acOtro'], campos: [
      { k: 'acEsc', l: 'Escaleras', tipo: 'chk', pdf: P(155.1, 331.1) },
      { k: 'acColg', l: 'Andamio colgante', tipo: 'chk', pdf: P(374.8, 331.1) },
      { k: 'acAnd', l: 'Andamio', tipo: 'chk', pdf: P(155.1, 342.7) },
      { k: 'acElev', l: 'Elevador de personas', tipo: 'chk', pdf: P(374.8, 342.7) },
      { k: 'acOtro', l: 'OTRO: ¿Cuál?', tipo: 'txt', pdf: B(462, 336, 562, 347, { al: 'c' }) },
    ] },
    { t: 'ANDAMIOS', fase: 'i', si: ['acAnd', 'acColg'], campos: [
      ...['¿El andamio se encuentra apoyado en una superficie plana y nivelada?', '¿El andamio y estructura están sin fisuras o corrosión y la tornillería está completa?',
        '¿Las plataformas del andamio se encuentran en buen estado y aseguradas a las vigas horizontales?', '¿Para más de 3 cuerpos: El andamio está sujeto a estructura firme?',
        '¿El andamio cuenta con rodapiés?', '¿Las barandas se encuentran en buen estado y aseguradas?', '¿Las escaleras se encuentran completas y en buen estado?']
        .map((l, i) => snna(`a${i + 1}`, l, A_FILAS[i], COL_AND)),
      { k: 'aObs', l: 'Observaciones', tipo: 'txt', pdf: B(21, 555.5, 181, 573, { ml: true, s: 7 }) },
    ] },
    { t: 'ESCALERAS', fase: 'i', si: ['acEsc'], campos: [
      ...['¿Los largueros y travesaños se encuentran en buen estado?', '¿La escalera posee zapatas antideslizantes?', '¿La escalera está sujeta a una estructura firme; en una altura mayor a 1,5 metros?',
        '¿Se realizó la prueba de inclinación adecuada a la escalera?', '¿La escalera se encuentra limpia y libre de residuos que puedan causar una caída?',
        '¿La longitud de la escalera permite que sobresalga mínimo 1 metro por encima del punto de apoyo superior?', '¿El apoyo de la escalera es firme y seguro en el suelo?',
        '¿El punto de apoyo superior es firme y resistente para soportar el peso de la escalera más la carga que se aplica?']
        .map((l, i) => snna(`e${i + 1}`, l, A_FILAS[i], COL_ESC)),
      { k: 'eObs', l: 'Observaciones', tipo: 'txt', pdf: B(182, 555.5, 371, 573, { ml: true, s: 7 }) },
    ] },
    { t: 'ELEVADOR DE PERSONAS', fase: 'i', si: ['acElev'], campos: [
      ...['¿El equipo elevador se encuentra ubicado en una superficie plana y nivelada?', '¿La superficie de la plataforma de trabajo se encuentra en adecuadas condiciones de orden, limpieza y acceso?',
        '¿La plataforma cuenta con barandillas completas?', '¿La plataforma cuenta con un sistema de parada de emergencia?', '¿Funcionan los controles de ascenso y descenso (local y remoto)?',
        '¿El sistema de cierre de la cesta está en buen estado?', '¿Se presentan líneas vivas de electricidad?', '¿Se conoce la ubicación de la válvula de seguridad para bajar y está presente el recurso preventivo?']
        .map((l, i) => snna(`v${i + 1}`, l, A_FILAS[i], COL_ELE)),
      { k: 'vObs', l: 'Observaciones', tipo: 'txt', pdf: B(372, 555.5, 576, 573, { ml: true, s: 7 }) },
    ] },
    { t: 'VERIFICACIÓN CONDICIONES GENERALES', fase: 'i', campos: [
      '¿La zona de trabajo está en condiciones de orden, limpieza y acceso?', '¿La zona de trabajo está protegida de lluvia o las condiciones climáticas son las adecuadas (no lluvia ni vientos fuertes)?',
      '¿Se han instalado barreras o cinta perimetral para aislar la zona y no permitir el paso de vehículos o personas?', '¿La zona del trabajo tiene instalada línea de vida o una estructura donde el trabajador pueda anclarse de forma segura?',
      '¿Si el trabajo se hace sobre el techo, se ha verificado su estado (no tejas húmedas, rotas o cristalizadas)?', '¿Se usan pasarelas y línea de vida para desplazarse sobre el techo?',
      '¿Se verificó la ubicación de líneas o equipos eléctricos energizados con el fin de mantener una distancia de seguridad a estos?', '¿Se realizó una evaluación de riesgos para dicho trabajo (reunión preoperacional)?']
      .map((l, i) => snna(`g${i + 1}`, l, G_FILAS[i], COL_GEN)) },
    { t: 'VERIFICACIÓN EQUIPO DE PROTECCIÓN CONTRA CAÍDAS', fase: 'i', nota: 'ARNÉS Y ESLINGAS (se debe inspeccionar cada uno de los equipos a utilizar por trabajador)', campos: [
      '¿Las argollas y hebillas se encuentran en perfectas condiciones, es decir no presentan deformaciones, resaltes o grietas?',
      '¿El arnés está equipado con los puntos de conexión necesarios: detención de caídas, posicionamiento para trabajo, descenso controlado, rescate?',
      '¿El absorbedor de caída se encuentra en buen estado?', '¿Los ganchos se abren con facilidad, están limpios e íntegros?',
      '¿El arnés presenta algún tipo de corte, deshilachamiento, orificios o rupturas?', '¿El cierre del mosquetón es automático y cuenta con sistema de seguridad de cuarto de giro?',
      '¿El mosquetón presenta golpes, deformaciones, corrosión o desgastes?']
      .map((l, i) => snna(`h${i + 1}`, l, G_FILAS[i + 1], COL_ELE)) },
  ],
};

// ---------------------------------------------------------------- ESPACIO CONFINADO (Excel TGT actualizado)
const C_GAS_FILAS = filas([269.4, 281.6, 294.1, 306.4, 318.9, 331.1, 343.6, 355.9]);
const C_GAS_COLS = { h0: [103.9, 135.2], n1: [198.0, 229.4], n2: [229.4, 260.6], n3: [260.6, 292.1], n4: [292.1, 323.4], n5: [323.4, 354.8], n6: [354.8, 386.1], n7: [386.1, 417.5], n8: [417.5, 447.6] };
export const GASES = [['o2', 'O2 (Oxígeno)', '19 - 21%'], ['lel', 'LEL (Lower Explosion Limit)', '<10%/=0% (MEM Hidroc.)'], ['co', 'CO (monóxido de carbono)', '25,0 ppm'],
  ['h2s', 'H2S (ácido sulfhídrico)', '10,0 ppm'], ['hcn', 'HCN (ácido cianhídrico)', 'C4,7 ppm'], ['no', 'NO (Óxido de nitrógeno)', '25,0 ppm'], ['no2', 'NO2 (Dióxido de nitrógeno)', '3,0 - 5,0 ppm']];
const C_REQ = filas([497.0, 514.2, 531.5, 548.8, 566.0, 583.2, 600.5, 617.8, 634.9, 652.1, 669.4, 686.6, 703.9]);
const reqC = (k, l, i, o = {}) => ({ k, l, tipo: 'sn', req: true, ...o, pdf: { si: P(182.3, cy(C_REQ[i])), no: P(213.7, cy(C_REQ[i])) } });
const epiC = (k, l, i) => [
  { k, l, tipo: 'sn', req: true, pdf: { si: P(370.45, cy(C_REQ[i])), no: P(401.8, cy(C_REQ[i])) } },
  { k: k + 'Obs', l: 'Observaciones', tipo: 'txt', pdf: B(417.5, C_REQ[i][0], 554.6, C_REQ[i][1]) },
];
const C_FIRMA = (pref, l, y0, y1, o = {}) => [
  { k: pref, l, tipo: 'firma', req: true, def: o.def, pdf: { n: B(30, y0 + 6.5, 250, y1), f: B(250, y0 + 1, 446, y1 - 1) } },
  { k: pref + 'Fecha', l: 'Fecha', tipo: 'fecha', req: true, def: 'hoy', pdf: B(447.6, y0 + 6.5, 500.9, y1, { al: 'c' }) },
  { k: pref + 'Hora', l: 'Hora', tipo: 'hora', req: true, def: 'ahora', pdf: B(500.9, y0 + 6.5, 554.6, y1, { al: 'c' }) },
];
const PERS_C = (p, l, y0, y1, req) => [
  { k: p + 'Nombre', l: 'Nombre', tipo: 'txt', req, pdf: B(26.1, y0, 166.6, y1) },
  { k: p + 'Cargo', l: 'Cargo', tipo: 'txt', pdf: B(166.6, y0, 229.4, y1, { al: 'c' }) },
  { k: p + 'Exp', l: 'Experiencia', tipo: 'sn', txtPdf: true, pdf: B(229.4, y0, 292.1, y1, { al: 'c' }) },
  { k: p + 'In', l: 'Hora de ingreso', tipo: 'hora', pdf: B(292.1, y0, 323.4, y1, { al: 'c' }) },
  { k: p + 'Out', l: 'Hora de salida', tipo: 'hora', fase: 'f', pdf: B(323.4, y0, 354.8, y1, { al: 'c' }) },
  { k: p + 'EspConf', l: 'Entrenamiento en espacios confinados', tipo: 'sn', txtPdf: true, pdf: B(354.8, y0, 447.6, y1, { al: 'c' }) },
  { k: p + 'RespEm', l: 'Entrenamiento en respuesta a emergencias', tipo: 'sn', txtPdf: true, pdf: B(447.6, y0, 554.6, y1, { al: 'c' }) },
];
const CONFINADO = {
  id: 'confinado', codigo: 'TGT-HSE-011_1.0', archivo: 'permisos/TGT-HSE-011.pdf', corto: 'Espacios confinados', icono: '⚠️', color: '#C00000',
  titulo: 'PERMISO DE TRABAJO - ESPACIOS CONFINADOS', gas: { cols: C_GAS_COLS, filas: C_GAS_FILAS, acceso: { si: P(152.9, 312.5), no: P(188.7, 312.5) } },
  finTexto: 'Mediciones durante el trabajo y hora de salida del personal',
  secciones: [
    { t: null, fase: 'i', campos: [
      { k: 'planta', l: 'Planta/ Obra', tipo: 'txt', req: true, def: 'planta', pdf: B(30, 92, 323.4, 109.1) },
      { k: 'area', l: 'Área/Lugar', tipo: 'txt', req: true, pdf: B(326, 92, 554.6, 109.1) },
      ...C_FIRMA('fSol', 'Nombre, apellido y firma del Solicitante', 109.1, 129.1, { def: 'yo' }),
      ...C_FIRMA('fResp', 'Nombre, apellido y firma del Responsable de ejecución', 129.1, 149.0),
      ...C_FIRMA('fAut', 'Nombre, apellido y firma del Autorizante (Responsable de área)', 149.0, 168.9),
      { k: 'descripcion', l: 'Descripción del trabajo a realizar (indicar las herramientas a utilizar)', tipo: 'area', req: true, pdf: B(26.1, 176, 554.6, 204.8, { ml: true }) },
    ] },
    { t: 'INSTRUCCIONES', fase: 'i', campos: [
      { tipo: 'info', l: '1 - El permiso original debe permanecer en el área de trabajo. 2 - Esta autorización es válida solo para el turno, fecha y personal indicado. 3 - En caso de responder NA a alguno de los requerimientos, deberá sustentarse en la parte OBSERVACIONES. 4 - Si alguno de los requerimientos no fuera cumplido, esta autorización NO PROCEDE.' },
    ] },
    { t: 'MEDICIÓN DE GASES · PREVIO ACCESO (MÁX. 5 MIN ANTES)', fase: 'i', campos: [
      { k: 'gas', tipo: 'gas', col: 'h0' },
      { k: 'acceso', l: 'ACCESO PERMITIDO', tipo: 'sn', req: true, debeSi: true, pdf: { si: P(152.9, 312.5), no: P(188.7, 312.5) } },
    ] },
    { t: 'Equipo detector de gas', fase: 'i', campos: [
      { k: 'detector', l: 'Equipo detector de Gas', tipo: 'txt', req: true, pdf: B(103.9, 355.9, 323.4, 374.5) },
      { k: 'marca', l: 'Marca', tipo: 'txt', pdf: B(354.8, 355.9, 554.6, 374.5) },
      { k: 'revisado', l: '¿Revisado?', tipo: 'sn', req: true, circulo: true, pdf: { si: P(119.5, 383.8), no: P(150.9, 383.8) } },
      { k: 'fechaRev', l: 'Fecha de revisión', tipo: 'fecha', pdf: B(229.4, 374.5, 292.1, 393.1, { al: 'c' }) },
      { k: 'operador', l: 'Nombre del operador del equipo medidor de gas', tipo: 'txt', req: true, pdf: B(447.6, 374.5, 554.6, 393.1, { al: 'c' }) },
      { k: 'operadorF', l: 'Firma y DNI/NIE del operador', tipo: 'firmaDni', pdf: { n: B(356, 393.1, 450, 411.6), f: B(450, 394, 553, 410.8) } },
    ] },
    { t: 'OTROS PELIGROS', fase: 'i', campos: [
      ...[['pFis', 'Físicos'], ['pQui', 'Químicos'], ['pBio', 'Biológicos'], ['pMec', 'Mecánicos']].flatMap(([k, l], i) => {
        const f = filas([420.9, 437.8, 454.6, 471.4, 488.1])[i];
        return [
          { k, l, tipo: 'sn', req: true, pdf: { si: P(119.55, cy(f)), no: P(150.9, cy(f)) } },
          { k: k + 'Esp', l: 'Especificar', tipo: 'txt', si: k, pdf: B(166.6, f[0], 354.8, f[1]) },
          { k: k + 'Ctrl', l: 'Controles', tipo: 'txt', si: k, pdf: B(354.8, f[0], 554.6, f[1]) },
        ];
      }),
    ] },
    { t: 'Requerimiento de seguridad', fase: 'i', campos: [
      reqC('r1', 'Aislamiento de zona de trabajo', 0), reqC('r2', 'Vaciado total del contenido', 1), reqC('r3', 'Lock-out/Tag-out', 2),
      reqC('r4', 'Iluminación', 3), reqC('r5', 'Accesos seguros', 4), reqC('r6', 'Requiere medios auxiliares de acceso', 5),
      reqC('r7', '¿Se informó al Dpto. Seguridad sobre la actividad?', 6), reqC('r8', '¿Se han establecido mecanismos de comunicación?', 7),
      reqC('r9', 'Extintores', 8), reqC('r10', 'Se dispone de sistema de rescate', 9), reqC('r11', 'Se dispone de herramientas ATEX', 10),
      { k: 'rOtros', l: 'Otros (especificar)', tipo: 'txt', pdf: B(52, 686.6, 166.6, 703.9) },
      reqC('r12', 'Otros', 11, { req: false, si: 'rOtros' }),
    ] },
    { t: 'EPIs', fase: 'i', campos: [
      ...epiC('e1', 'Protección de la cabeza con barbiquejo', 0), ...epiC('e2', 'Protección visual', 1), ...epiC('e3', 'Protección de manos', 2),
      ...epiC('e4', 'Protección de pies', 3), ...epiC('e5', 'Protección auditiva', 4), ...epiC('e6', 'Protección respiratoria', 5),
      ...epiC('e7', 'Trajes de protección', 6), ...epiC('e8', 'Arnés - Línea de vida', 7),
    ] },
    { t: 'EQUIPOS', fase: 'i', campos: [
      ...epiC('q1', 'Máscara con línea de aire', 9), ...epiC('q2', 'Detector de gases', 10), ...epiC('q3', 'Recurso preventivo', 11),
    ] },
    { t: 'PERSONAL INGRESANTE', fase: 'i', grupos: [['Persona 1', 'i1'], ['Persona 2', 'i2']],
      campos: [...PERS_C('i1', '', 712.9, 731.4, true), ...PERS_C('i2', '', 731.4, 749.9, false)] },
    { t: 'PERSONAL VIGÍA (Recurso preventivo)', fase: 'i', grupos: [['Vigía', 'vg']], campos: PERS_C('vg', '', 758.9, 783.1, true) },
    { t: 'Método de comunicación (a usar por el vigía y el personal autorizado a ingresar)', fase: 'i', campos: [
      { k: 'metodo', l: '', tipo: 'area', req: true, pdf: B(26.1, 792, 554.6, 819.9, { ml: true }) },
    ] },
    { t: 'MEDICIONES DURANTE EL TRABAJO (Nº1 – Nº8)', fase: 'm', campos: [{ k: 'gasM', tipo: 'gasSerie' }] },
  ],
};

export const PERMISOS = { caliente: CALIENTE, loto: LOTO, altura: ALTURA, confinado: CONFINADO };
export const ORDEN_PERMISOS = ['caliente', 'loto', 'altura', 'confinado'];
// Todos los campos de un permiso (aplanado)
export const camposDe = def => def.secciones.flatMap(s => s.campos.map(c => ({ ...c, fase: c.fase || s.fase, seccion: s })));
