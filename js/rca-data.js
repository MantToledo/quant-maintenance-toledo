// =====================================================================
//  Contenido de ayuda y listas del módulo RCA.
//  Origen: "PPI 2 - Implement RCA v4.0", "RCA_spanish_rev02" (J. Baptista),
//  "Quant RCA Plus v1.0 es" y "PPI 2 - Quant RCA template 3.0 es".
//  Editar aquí para adaptar listas o textos de ayuda.
// =====================================================================

// Umbrales por defecto (h de paro). Diap. 56-57: 2 h y 8 h son la recomendación base.
export const RCA_UMBRALES_DEF = { n2: 2, n3: 8 };

export const NIVELES = {
  1: { nombre: 'Nivel 1 · Orden de trabajo', corto: 'OT', color: '#ADAFAF',
       txt: 'Paro por debajo del umbral de RCA. Formulario básico de OT: datos del paro, centro de coste, máquina, síntomas, 5 porqués y acciones ejecutadas. PDF al supervisor. Puede hacer un RCA voluntario si lo considera útil.' },
  2: { nombre: 'Nivel 2 · RCA', corto: 'RCA', color: '#2494A2',
       txt: 'Problema moderado. RCA de 1 página: definición precisa, 5 porqués, causa raíz y acciones con responsable y fecha.' },
  3: { nombre: 'Nivel 3 · RCA+', corto: 'RCA+', color: '#002C5F',
       txt: 'Problema mayor. Análisis completo en 4 fases (Planificar · Hacer · Revisar · Actuar) con Ishikawa 6M y 5 porqués.' },
};

export const AREAS = ['Sala calderas vapor', 'Sala calderas A.C.S', 'Agua helada Engie', 'Torre de refrigeración', 'Sala compresores',
  'Climatizadoras', 'Fabricación', 'Llenadora', 'Saladero', 'Envasadora', 'Encajado / paletizado', 'Lavandería', 'Taller / almacenes', 'Otra'];

export const EQUIPOS = ['Caldera de vapor', 'Caldera A.C.S', 'Enfriadora agua helada', 'Torre FROMFROID', 'Compresor GA18 VSDFF', 'Compresor GA 11FF',
  'Compresor GA 55VSD+FF', 'Soplante', 'Climatizadora CATRI', 'Llenadora', 'Puente grúa saladero', 'Envasadora', 'Baño María', 'Soplador Fibosa',
  'Cintas unificadoras', 'Formadora de cajas', 'Cerradora de cajas', 'Robot paletizador', 'Enfardadora', 'Flejadora', 'Lavadora', 'Secadora'];

export const DISCIPLINAS = ['Mecánica', 'Eléctrica', 'Instrumentación', 'Automatización', 'Producción', 'Otra'];
export const FRECUENCIAS = ['Primera ocurrencia', 'Anual', 'Mensual', 'Semanal', 'Diaria'];

export const MODOS_FALLA = ['Rotura', 'Desgaste', 'Soltura / aflojamiento', 'Fuga', 'Atasco / bloqueo', 'Corrosión', 'Sobrecalentamiento',
  'Cortocircuito', 'Quemado', 'Fisura / fatiga', 'Desalineación', 'Obstrucción', 'Deformación', 'Fallo de señal / sensor', 'Fallo de software / PLC'];

export const SINTOMAS = ['Vibración', 'Ruido anormal', 'Humo', 'Olor', 'Temperatura alta', 'Fuga visible', 'Polvo', 'Alarma en PLC / HMI',
  'Disparo de protección', 'Baja producción / velocidad', 'Producto defectuoso', 'Consumo eléctrico anormal', 'Sin síntoma previo'];

export const CAUSAS_PRIMARIAS = ['Mantenimiento deficiente', 'Operación inadecuada', 'Diseño / selección inadecuada', 'Repuesto o material defectuoso',
  'Montaje / instalación incorrecta', 'Lubricación deficiente', 'Fin de vida útil', 'Condiciones ambientales', 'Materia prima / producto', 'Otra'];

export const ACCIONES_INMEDIATAS = ['Reemplazar', 'Reparar', 'Ajustar', 'Limpiar', 'Lubricar', 'Reapretar', 'Rearmar', 'Puentear temporalmente'];

// Diap. 54-58: tres tipos de raíces
export const TIPOS_RAIZ = [
  { k: 'Física', d: 'Algo falló (pieza, componente). Si solo se reemplaza el componente, volverá a fallar.' },
  { k: 'Humana', d: 'Alguien hizo o no hizo algo (olvido, decisión errónea, información pobre). No culpabilizar: buscar por qué ocurrió.' },
  { k: 'Organizacional', d: 'Algo del sistema lo permitió (sin procedimiento, sin formación, sin propietario, prioridades). Solo estas previenen la recurrencia.' },
];

// Diap. 31 / 56 / 96: mecanismos físicos
export const MECANISMOS = [
  { k: 'Sobrecarga', d: 'Una carga única deforma o rompe la pieza (error de operación, accidente).' },
  { k: 'Fatiga', d: 'Cargas fluctuantes durante tiempo (térmica, mecánica, desequilibrio, desalineación, resonancia). Deja marcas de playa.' },
  { k: 'Corrosión', d: 'Material inadecuado, químicos, ambiente, derrames. Reduce la resistencia de diseño.' },
  { k: 'Desgaste', d: 'Lubricación, contaminación, desalineación, carga excesiva.' },
  { k: 'No aplica / desconocido', d: '' },
];

// Diap. 101-103: causas comunes por rama (Ishikawa 6M)
export const ISHIKAWA = [
  { k: 'Método', causas: ['Sobrecarga de trabajo', '"Buena práctica" del turno', 'No existe procedimiento', 'Procedimiento incorrecto', 'Prioridades insuficientes'] },
  { k: 'Máquina', causas: ['Corrosión', 'Acceso deficiente', 'Desgaste (lubricación, contaminación, desalineación, carga)', 'Fatiga (térmica, mecánica, desequilibrio, resonancia)'] },
  { k: 'Mano de obra', causas: ['Olvido', 'Componente equivocado pedido', 'Decisión errónea', 'Ceguera situacional (aceptar el problema como normal)', 'Información pobre', 'Sin propietario / responsable'] },
  { k: 'Material', causas: ['Problema de materia prima', 'Material externo entró en la máquina', 'Repuesto de mala calidad'] },
  { k: 'Medición', causas: ['Instrumento fuera de calibración', 'Instrumento fuera de rango', 'Especificaciones pobres'] },
  { k: 'Medio ambiente', causas: ['Exceso de humedad', 'Exceso de calor', 'Polvo / suciedad', 'Agua / limpieza (CIP, lavado)'] },
];

// RCA+ / diap. 110-111: tipos de acciones a largo plazo
export const TIPOS_ACCION = ['Modificación del equipo (design-out)', 'Actualizar mantenimiento preventivo (GMAO)', 'Actualizar procedimiento correctivo',
  'Mantenimiento basado en condición', 'Lección de un punto (LUP)', 'Actualizar procedimiento de operación', 'Poka-yoke', 'Revisar nivel de inventario',
  'Formación', 'Nuevas herramientas', 'Control de calidad de recepción', 'Otra'];

export const SEGUIMIENTO_SEMANAS = [1, 2, 4, 8, 26];

// Textos de ayuda (se muestran plegados en cada paso)
export const AYUDA = {
  inicio: 'Regla del triple 5: tómese 5 minutos para observar la escena antes de que se destruya la evidencia; use los 5 sentidos; pregunte 5 veces ¿por qué?',
  definicion: 'Defina el problema como UN OBJETO + UN DEFECTO. Ejemplo correcto: "Motor 1045 – fallo rodamiento lado no accionamiento". Evite narrar la historia completa: eso va en evidencias.',
  evidencias: '"Es un error capital teorizar antes de tener datos" (S. Holmes). Recoja las 5P: Posición, Personas, Piezas, Papel y Paradigmas. Prioridad: Posición y Personas primero (se pierden antes), luego Piezas, Papel y Paradigmas. Haga fotos antes de desmontar y guarde las piezas dañadas etiquetadas.',
  porques: 'Pregunte "¿por qué?" sobre la respuesta anterior hasta llegar a algo sobre lo que pueda actuar. Termine donde tenga influencia. Limitaciones: tendencia a quedarse en el síntoma; no se encuentran causas que no se conocen; si aparecen dos respuestas, hay ramificación (puertas Y/O) → anote ambas.',
  raiz: 'La causa raíz es un sistema: suele haber una raíz física, una humana y una organizacional. El RCA se enfoca en sistemas y procesos, no en culpables: "¿saber quién lo hizo evitará que vuelva a pasar?"',
  ishikawa: 'Lluvia de ideas: no descarte ninguna causa, aunque sea poco probable; cada causa puede generar otra idea. Marque con ★ las que se analizarán con 5 porqués.',
  verificar: '"Cuando eliminas lo imposible, lo que queda, por improbable que parezca, debe ser la verdad." Para cada causa analizada indique si la evidencia la confirma, la deja como posible o la descarta.',
  acciones: 'Estrategias: ELIMINAR la falla (mejor) o MITIGAR sus consecuencias (siempre posible). Evite soluciones categóricas ("re-formar", "actualizar procedimiento") si no atacan la causa raíz. Una acción bien implementada vale más que diez en el plan. No asigne muchas acciones a una sola persona ni ejecute muchas a la vez (efectos cruzados).',
  revisar: 'Tras ejecutar las acciones, compruebe el resultado a +1, +2, +4, +8 y +26 semanas. Si el problema reaparece, reabra este RCA en lugar de empezar de cero.',
  estandarizar: 'El valor real del RCA está en extender la solución: ¿dónde más puede ocurrir esta falla? ¿Dónde más puede usarse esta solución?',
};

// "48 cuestiones de orientación en una investigación" (PERGUNTAS.pdf).
// Correcciones de texto: existem→existen, recompilar→recopilar, volve→volver.
export const PREGUNTAS = {
  '¿Quién?': ['¿A quién afecta este problema?', '¿Quién se enfrenta a las mayores consecuencias?', '¿Quién tiene el poder en esta situación?',
    '¿Quién podría ver esto de manera diferente?', '¿Quiénes son los principales actores involucrados?', '¿Quién se beneficia de este resultado?',
    '¿Quién más podría ser consultado?', '¿Quién podría proporcionar más información?'],
  '¿Qué?': ['¿Cuál es el problema en cuestión?', '¿Cuáles son los principales argumentos?', '¿Cuál es la evidencia?', '¿Qué suposiciones se hacen?',
    '¿Cuáles son las posibles consecuencias?', '¿Qué alternativas existen?', '¿Cuáles son los riesgos de cada alternativa?', '¿Qué pasos se pueden tomar a continuación?'],
  '¿Dónde?': ['¿Dónde se convirtió esto en un problema por primera vez?', '¿Dónde es más evidente el problema?', '¿Dónde podemos encontrar datos de apoyo?',
    '¿Dónde han funcionado las soluciones antes?', '¿Dónde se necesitan más los recursos?', '¿Dónde se encuentran los posibles obstáculos?',
    '¿Dónde podemos implementar soluciones primero?', '¿Dónde debemos monitorear los resultados?'],
  '¿Cuándo?': ['¿Cuándo surgió esto por primera vez?', '¿Cuándo suelen aparecer los efectos?', '¿Cuándo fue la última vez que se recopilaron los datos?',
    '¿Cuándo es el mejor momento para actuar?', '¿Cuándo se ha intentado la solución?', '¿Cuál es el plazo para actuar?',
    '¿Cuándo deberíamos esperar ver resultados?', '¿Cuándo revisaremos los avances?'],
  '¿Por qué?': ['¿Por qué es importante este tema?', '¿Por qué surgió en primer lugar?', '¿Por qué se prefieren ciertas soluciones?',
    '¿Por qué pueden diferir las opiniones?', '¿Por qué no se ha abordado esto antes?', '¿Por qué algunos se ven más afectados que los demás?',
    '¿Por qué es necesaria una acción inmediata?', '¿Por qué deberíamos volver a visitarlo en el futuro?'],
  '¿Cómo?': ['¿Cómo empezó este problema?', '¿Cómo afecta esto a los diferentes grupos?', '¿Cómo podemos recopilar más datos?',
    '¿Cómo han abordado otros problemas similares?', '¿Cómo implementaremos la solución?', '¿Cómo mediremos el éxito?',
    '¿Cómo debemos comunicar los cambios?', '¿Con qué frecuencia debemos reevaluar?'],
};
// Selección por fase (nº de pregunta 1-8 de cada bloque)
export const PREGUNTAS_FASE = {
  investigar: { '¿Quién?': [1, 5, 7, 8], '¿Qué?': [1, 3, 4], '¿Dónde?': [1, 2, 3], '¿Cuándo?': [1, 2, 3], '¿Cómo?': [1, 3], '¿Por qué?': [2, 5] },
  causas: { '¿Qué?': [3, 4], '¿Por qué?': [2, 4, 5], '¿Cómo?': [1, 4], '¿Quién?': [4] },
  solucion: { '¿Qué?': [6, 7, 8], '¿Dónde?': [4, 7], '¿Cuándo?': [6, 7], '¿Cómo?': [5, 6], '¿Por qué?': [3, 7], '¿Quién?': [6] },
  seguimiento: { '¿Dónde?': [8], '¿Cuándo?': [8], '¿Cómo?': [7, 8], '¿Por qué?': [8] },
};
