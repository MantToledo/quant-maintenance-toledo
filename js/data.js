// =====================================================================
//  Contenido de los formularios (origen: "5s - TGT OLVEGA.xlsx" hoja
//  " Check list" y "Registro diario de mantenimiento 2.xlsx").
//  Para cambiar preguntas, zonas o puntos del registro: editar SOLO aquí.
// =====================================================================

// Colores de zona tomados de la hoja "2. Accomplishment" de la Excel.
export const ZONAS = [
  { id: 1, nombre: 'TALLER DE MANTENIMIENTO', color: '#00B0F0', texto: '#000000',
    secciones: [
      { titulo: 'BANCOS Y ARMARIOS', items: [
        '¿Están los bancos despejados y sin herramienta o materiales?',
        '¿Está todo debidamente ordenado dentro de los cajones y armarios?' ] },
      { titulo: 'MAQUINARIA PRENSA', items: [
        '¿Están las máquinas limpias de viruta o aceites?',
        '¿Están las máquinas con sus protecciones debidamente puestas?' ] },
      { titulo: 'SUELO Y ZONAS DE PASO', items: [
        '¿Hay objetos en las zonas de paso?',
        '¿Está el suelo limpio de viruta o aceite?' ] },
      { titulo: 'TALLER', items: [
        '¿Están los bancos ordenados y limpios?',
        'Si hay algún trabajo empezado, ¿está debidamente ordenado?',
        'Tornillería y racoraje, ¿hay alguna ubicación cercana a agotarse?',
        '¿Está la estantería de materiales en orden y todos los materiales identificados?',
        '¿Está el suelo despejado, todo dentro de las líneas demarcadas?' ] },
    ] },
  { id: 2, nombre: 'MECANIZADOS Y SOLDADURA', color: '#92D050', texto: '#000000',
    secciones: [
      { titulo: 'ZONA DE MECANIZADOS', items: [
        '¿Está el banco de trabajo debidamente ordenado?',
        '¿Están las máquinas limpias de viruta o aceites?',
        '¿Están las máquinas con sus protecciones debidamente puestas?',
        '¿Está el suelo limpio de aceite o trapos?',
        '¿Hay algún bidón próximo o por debajo de 1/4 del total?' ] },
      { titulo: 'ZONA DE SOLDADURA', items: [
        '¿Está el banco de trabajo debidamente ordenado?',
        '¿Está todo debidamente ordenado dentro de los cajones y armarios?',
        '¿Está el suelo limpio?',
        '¿Están los equipos (soldadura, radial, etc.) en buenas condiciones?',
        '¿Hay suficientes consumibles?',
        'Electrodos (mín. 1 paquete sin abrir)',
        'Discos de corte (mín. 5)',
        'Discos de desbaste (mín. 5)' ] },
    ] },
  { id: 3, nombre: 'ALMACENES SUPERIOR E INFERIOR', color: '#FFFF00', texto: '#000000',
    secciones: [
      { titulo: 'ALMACÉN INFERIOR', items: [
        '¿Hay cajas u otros objetos en el pasillo?',
        '¿Sobresale algún ítem de su balda?',
        '¿Está el área de cables y tubos despejada y organizada?',
        '¿Está el suelo despejado y limpio?' ] },
      { titulo: 'ALMACÉN SUPERIOR', items: [
        '¿Hay cajas u otros objetos en el pasillo?',
        '¿Sobresale algún ítem de su balda?',
        '¿Está el área de cables y tubos despejada y organizada?',
        '¿Está el suelo despejado y limpio?' ] },
    ] },
  { id: 4, nombre: 'OFICINA Y SAS MTO', color: '#FFC000', texto: '#000000',
    secciones: [
      { titulo: 'OFICINA', items: [
        '¿Están las mesas organizadas?',
        '¿Hay paquetes por el suelo?',
        '¿Está la sala organizada y limpia?',
        '¿Está el suelo despejado y limpio?' ] },
      { titulo: 'SAS MTO', items: [
        '¿Está el suelo despejado y limpio?',
        '¿Están las botas de cada proceso en su sitio?',
        '¿Está la ropa de cada sector ubicada en su debido sitio?',
        '¿Está el pediluvio con hipoclorídrico?' ] }, // texto original de la Excel: revisar producto
    ] },
  { id: 5, nombre: 'ALMACÉN AUXILIAR Y ACEITES / QUÍMICOS', color: '#7030A0', texto: '#FFFFFF',
    secciones: [
      { titulo: 'ALMACÉN DE ACEITES Y QUÍMICOS', items: [
        '¿Está el palé o las cajas debidamente ordenados?',
        '¿Están todas las latas y bidones debidamente cerrados?',
        '¿Hay recipientes no identificados y homologados?',
        '¿Está el suelo limpio de aceite o trapos?',
        '¿Hay algún bidón próximo o por debajo de 1/4 del total?' ] },
      { titulo: 'ALMACÉN AUXILIAR', items: [
        '¿Hay cajas u otros objetos en el pasillo?',
        '¿Sobresale algún ítem de su balda?',
        '¿Está el área de cables y tubos despejada y organizada?',
        '¿Está el suelo despejado y limpio?',
        '¿Las cajas y/o palés están ordenados?' ] },
    ] },
  { id: 6, nombre: 'ALMACÉN DE TUBOS, CARRETILLA Y RESIDUOS', color: '#767171', texto: '#FFFFFF',
    secciones: [
      { titulo: 'ALMACÉN DE TUBOS', items: [
        '¿Sobresale algún ítem de su balda?',
        '¿Está el suelo despejado y limpio?',
        '¿Los tubos están ordenados y en su sitio?' ] },
      { titulo: 'CARRETILLA', items: [
        '¿Está cargada la batería?',
        '¿Está lleno el depósito?',
        '¿Está la carretilla limpia y en condiciones de uso?',
        '¿Está la carretilla sin fugas de aceite?' ] },
      { titulo: 'RESIDUOS A', items: [
        '¿Está el suelo despejado y limpio?',
        '¿Está el GRG a punto de vaciar?',
        '¿Hay fugas de fluido en el suelo?' ] },
      { titulo: 'RESIDUOS B', items: [
        '¿Está el suelo despejado y limpio?',
        '¿Está el GRG a punto de vaciar?',
        '¿Hay fugas de fluido en el suelo?' ] },
    ] },
];

// Rotación por defecto observada en "CALENDARIO 5s 2023.xlsx":
// cada técnico revisa uno de estos grupos de zonas por semana.
export const GRUPOS_ROTACION = [[1, 2], [3], [4, 6], [5]];

// ---------------------------------------------------------------------
// Registro diario de mantenimiento.
// tipo 'item'  -> CONFORME / NO CONFORME / OBSERVACIONES
// valores      -> campos numéricos que se piden en la línea
// prod: true   -> sección que solo aplica en días de producción
// pagina       -> página del PDF (1 o 2)
// ---------------------------------------------------------------------
export const REGISTRO = [
  { area: 'Sala Calderas VAPOR', prod: true, pagina: 1, grupos: [   // sin producción: NA - No aplica (14/12/2026)
    { titulo: 'CALDERA DE VAPOR', items: [
      { n: 'Bombas', d: 'Revisar las posibles fugas' },
      { n: 'Presión vapor', d: 'Revisar presión vapor. Presión teórica: 5,5-7 bar.', valores: [{ k: 'valor', l: 'Valor real', u: 'bar' }] },
      { n: 'Depósitos', d: 'Revisión depósito sal filtro descalcificador. Revisión bidones desmineralizadores' },
      { n: 'Tuberías', d: 'Inspección de las tuberías visibles para ver si tienen fugas' },
      { n: 'Tubería salida', d: 'Observe si presentan fugas por arriba y por abajo' },
      { n: 'Reloj', d: 'Rearmar' },
      { n: 'Agua', d: 'Revisar funcionamiento de la bomba, nivel en el visor y nivel de depósito' },
    ] } ] },
  { area: 'Sala Calderas A.C.S', pagina: 1, grupos: [
    { titulo: 'CALDERAS', items: [
      { n: 'Bombas y colector', d: 'Revisar las posibles fugas' },
      { n: 'Temperatura salida agua en colector', d: '', valores: [{ k: 'valor', l: 'Valor real', u: 'ºC' }] },
      { n: 'Depósito agua', d: 'Revisión nivel del tanque' },
      { n: 'Revisar posibles fallos en cuadro eléctrico', d: '' },
    ] } ] },
  { area: 'Agua Helada Engie', pagina: 1, grupos: [
    { titulo: 'TEMPERATURA Y PRESIÓN', items: [
      { n: 'Temperatura y presión salida agua helada', d: '', valores: [{ k: 'temp', l: 'Temperatura', u: 'ºC' }, { k: 'pres', l: 'Presión', u: 'bar' }] },
    ] },
    { titulo: 'CUADRO DE TRATAMIENTO', items: [
      { n: 'Revisión de filtros', d: 'Limpiar si fuera necesario' },
      { n: 'Comprobar químicos', d: 'Comprobar que los bidones tengan nivel y no haya alarmas en el cuadro' },
    ] } ] },
  { area: 'Torre de refrigeración FROMFROID', pagina: 1, grupos: [
    { titulo: 'CUADRO DE TRATAMIENTO', items: [
      { n: 'Revisión de filtros', d: 'Limpiar si fuera necesario' },
      { n: 'Comprobar químicos', d: 'Comprobar que las garrafas tengan nivel y no haya alarmas en el cuadro' },
    ] } ] },
  { area: 'Sala Compresores', pagina: 1, grupos: [
    { titulo: 'COMPRESORES', items: [
      { n: 'GA18 VSDFF', d: 'Revisar presión de suministro', valores: [{ k: 'valor', l: 'Presión real', u: 'bar' }] },
      { n: 'GA 11FF', d: 'Revisar presión de suministro', valores: [{ k: 'valor', l: 'Presión real', u: 'bar' }] },
      { n: 'GA 55VSD+FF', d: 'Revisar presión de suministro', valores: [{ k: 'valor', l: 'Presión real', u: 'bar' }] },
      { n: 'Purgador aire', d: 'Revisar si tiene líquido y purga bien' },
      { n: 'Acumulador de aire', d: 'Revisar presión de suministro', valores: [{ k: 'valor', l: 'Presión real', u: 'bar' }] },
    ] },
    { titulo: 'SOPLANTE', items: [
      { n: 'Comprobar presión de salida', d: '', valores: [{ k: 'valor', l: 'Presión', u: 'bar' }] },
      { n: 'Porcentaje de trabajo', d: '', valores: [{ k: 'valor', l: 'Trabajo', u: '%' }] },
      { n: 'Comprobar temperatura del elemento', d: '', valores: [{ k: 'valor', l: 'Temperatura', u: 'ºC' }] },
      { n: 'Horas de trabajo', d: '', valores: [{ k: 'valor', l: 'Horas', u: 'h' }] },
    ] } ] },
  { area: 'Climatizadora CATRI', pagina: 1, grupos: [
    { titulo: 'CLIMATIZADORA CATRI', items: [
      { n: 'Comprobar fallos activos', d: '' },
      { n: 'Temperatura cámara nº1', d: '', valores: [{ k: 'valor', l: 'Valor real', u: 'ºC' }] },
      { n: 'Temperatura cámara nº2', d: '', valores: [{ k: 'valor', l: 'Valor real', u: 'ºC' }] },
      { n: 'Temperatura sala de expediciones', d: '', valores: [{ k: 'valor', l: 'Valor real', u: 'ºC' }] },
    ] },
    { titulo: 'CLIMATIZADORAS SALAS', items: [
      { n: 'Clima Sala blanca', d: '' },
      { n: 'Clima Requesón', d: '' },
      { n: 'Clima Fabricación', d: '' },
      { n: 'Revisión fallos en cuadro principal climas', d: '' },
    ] } ] },
  { area: 'FABRICACIÓN', prod: true, pagina: 2, grupos: [
    { titulo: 'SALA DE FABRICACIÓN', items: [
      { n: 'Ronda por todos los puestos', d: 'Comprobar el correcto arranque de cada zona sin incidencias' },
    ] },
    { titulo: 'LLENADORA', items: [
      { n: 'Revisar estado de las cintas de desuerado, revisar estado de la grapa', d: 'Comunicar al responsable de la zona en caso de que estuvieran mal antes de producir' },
      { n: 'Lubricar husillos conformadores de la llenadora', d: 'Limpiar exceso si lo hubiera, comprobar funcionamiento' },
      { n: 'Revisión tensión de las cadenas de los conformadores', d: 'Tensar si fuera necesario' },
      { n: 'Lubricar repartidor', d: 'Limpiar exceso si lo hubiera, comprobar funcionamiento' },
    ] } ] },
  { area: 'SALADERO', prod: true, pagina: 2, grupos: [
    { titulo: 'PUENTE GRÚA', items: [
      { n: 'Mecanismo bloqueo jaulones', d: 'Limpiar y engrasar cilindros de bloqueo (volver a limpiar exceso)' },
      { n: 'Palpadores detección jaula', d: 'Compruebe si detectan correctamente' },
      { n: 'Revisar el correcto funcionamiento del conductímetro de la salmuera', d: 'Desmontar y limpiar en caso necesario' },
      { n: 'Estado de la sirga', d: '' },
    ] } ] },
  { area: 'ENVASADORA', prod: true, pagina: 2, grupos: [
    { titulo: 'ENVASADORA', items: [
      { n: 'Estado de los calentamientos', d: 'Comprobar el correcto arranque de cada estación y de las cintas' },
    ] },
    { titulo: 'BAÑO MARÍA', items: [
      { n: 'Revisión temperatura', d: 'Comprobar correcto funcionamiento de electroválvula de vapor' },
      { n: 'Revisión nivel de agua', d: 'Ajuste o limpieza de boya en caso de mal nivel' },
      { n: 'Revisión correcto funcionamiento de la cinta', d: 'Ajustar si fuera necesario' },
    ] },
    { titulo: 'SOPLADOR FIBOSA', items: [
      { n: 'Comprobar que los sopladores estén bien orientados y regulados en altura', d: 'Regular si fuera necesario' },
      { n: 'Revisión correcto funcionamiento de la cinta', d: 'Ajustar si fuera necesario' },
    ] },
    { titulo: 'CINTAS UNIFICADORAS Y DE SALIDA', items: [
      { n: 'Comprobar que los quesos salgan espaciados', d: 'Modificar parámetros si fuera necesario' },
      { n: 'Revisión correcto funcionamiento de las cintas', d: 'Ajustar si fuera necesario' },
    ] } ] },
  { area: 'ENCAJADO', prod: true, pagina: 2, grupos: [
    { titulo: 'FORMADORA DE CAJAS', items: [
      { n: 'Bidón pegamento', d: 'Comprobar nivel de bidón' },
      { n: 'Grupo de cola', d: 'Asegurarse de que tenga suficiente temperatura para trabajar' },
    ] },
    { titulo: 'CERRADORA DE CAJAS', items: [
      { n: 'Bidón pegamento', d: 'Comprobar nivel de bidón' },
      { n: 'Grupo de cola', d: 'Asegurarse de que tenga suficiente temperatura para trabajar' },
    ] },
    { titulo: 'ROBOT', items: [
      { n: 'Comprobar que rearma zona paletizado', d: 'Comprobar que rearma puertas robot, enfardadora, panel central encajado' },
    ] },
    { titulo: 'FLEJADORA', items: [
      { n: 'Sirga', d: 'Comprobar estado de sirga' },
    ] },
    { titulo: 'LAVADORA Y SECADORA', items: [
      { n: 'Incidencias check list', d: 'Comprobar si hay incidencias en el check list de ambas máquinas' },
    ] } ] },
];

export const ESCALA = [
  { v: 0, t: 'No realizado' },
  { v: 1, t: 'Realizada comprobación pero tareas pendientes' },
  { v: 2, t: 'Finalizado y subsanadas las deficiencias' },
];

export const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
