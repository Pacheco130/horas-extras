// Lógica matemática y extracción de datos del archivo .xlsx
// Librería utilizada: xlsx (SheetJS)
import * as XLSX from 'xlsx';

// ---------------------------------------------------------------------------
// Constantes de columnas según la estructura del Excel (coordenadas).
// En una matriz generada con header:1, cada fila es un arreglo y los índices
// empiezan en 0, por lo que: H -> 7, I -> 8, U -> columna 21 -> 20.
// ---------------------------------------------------------------------------
const COL_TURNO = 7;   // Columna H: Identificador del turno
const COL_ENTRADA = 8; // Columna I: Hora de entrada
const COL_SALIDA = 20; // Columna U: Hora de salida

// Definición estricta de los 3 turnos operativos y la hora base
// (punto a partir del cual empiezan a contar las horas extras),
// expresada en MINUTOS desde la medianoche.
export const TURNOS = [
  {
    nombre: 'Primer Turno',
    rango: '22:00 a 05:00',
    baseMinutos: 6 * 60, // 06:00 = 360
    cruzaMedianoche: true,
  },
  {
    nombre: 'Segundo Turno',
    rango: '06:00 a 14:00',
    baseMinutos: 14 * 60, // 14:00 = 840
    cruzaMedianoche: false,
  },
  {
    nombre: 'Tercer Turno',
    rango: '14:00 a 21:30',
    baseMinutos: 22 * 60, // 22:00 = 1320
    cruzaMedianoche: false,
  },
];

// ---------------------------------------------------------------------------
// parseHoraAMinutos: convierte una celda de Excel a "minutos totales desde la
// medianoche" (ej. 14:00 -> 840).
//
// IMPORTANTE: NO se usa new Date() para comparar horas, porque JavaScript
// aplica la zona horaria local y puede desplazar el resultado. Todo se
// resuelve con aritmética de minutos.
// Formatos soportados:
//  - Número serial de Excel (fracción del día): 0.6875 -> 16:30 -> 990
//  - Texto "HH:MM" o "HH:MM:SS" (con posible AM/PM)
//  - Objeto Date (solo se toman sus horas/minutos, sin zona horaria)
// ---------------------------------------------------------------------------
function parseHoraAMinutos(valor) {
  if (valor instanceof Date && !isNaN(valor)) {
    return valor.getHours() * 60 + valor.getMinutes();
  }

  if (typeof valor === 'number' && !isNaN(valor)) {
    // La parte fraccionaria del serial representa la fracción del día
    const fraccion = valor - Math.floor(valor);
    return Math.round(fraccion * 24 * 60) % 1440;
  }

  if (typeof valor === 'string') {
    const limpio = valor.trim();
    const match = limpio.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      if (/p\.?m\.?/i.test(limpio) && h < 12) h += 12;
      if (/a\.?m\.?/i.test(limpio) && h === 12) h = 0;
      if (h >= 0 && h < 24 && m >= 0 && m < 60) return h * 60 + m;
    }
  }
  return null;
}

// Convierte minutos desde medianoche a texto "HH:MM" (para mostrar)
function minutosATexto(minutos) {
  const h = Math.floor(minutos / 60) % 24;
  const m = minutos % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// redondearHorasExtra: horas extra en BLOQUES DE 45 MINUTOS, sin tope.
// SOLO HORAS CERRADAS: no se asignan medias horas (nunca .5).
//   - Menos de 45 min extra        -> 0
//   - A partir de 45 min en adelante -> la siguiente hora extra
//   - Cada 45 minutos adicionales    -> suma otra hora extra
//     (45 -> 1, 90 -> 2, 135 -> 3, 180 -> 4, ... sin límite máximo)
// El valor 2.5 está estrictamente prohibido.
// ---------------------------------------------------------------------------
export function redondearHorasExtra(minutos) {
  if (minutos < 45) return 0;                    // menos de 45 min -> 0
  return 1 + Math.floor((minutos - 45) / 45);    // cada 45 min suma otra hora extra
}

// Mapa de coincidencia EXACTA (===), sin búsqueda parcial.
// Solo estos tres textos literales (con sus espacios y mayúsculas)
// son válidos; cualquier otro valor descarta la fila.
const MAPA_TURNOS = new Map([
  ['22:00 - 05:00( Sin Comida )', TURNOS[0]],
  ['06:00 - 14:00( Sin Comida )', TURNOS[1]],
  ['14:00 - 21:30( Sin Comida )', TURNOS[2]],
]);

// Identifica el turno SOLO si el texto es idéntico al patrón oficial.
function clasificarTurno(textoH) {
  if (textoH === '' || textoH == null) return null;
  const valor = typeof textoH === 'string' ? textoH : String(textoH);
  return MAPA_TURNOS.get(valor) ?? null;
}

// ---------------------------------------------------------------------------
// procesarArchivoExcel: punto de entrada. Valida estructura, extrae H/I/U,
// filtra filas inválidas y calcula las horas extras.
// ---------------------------------------------------------------------------
export async function procesarArchivoExcel(file) {
  let workbook;
  try {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new Error('Error: El archivo no es válido o no tiene la estructura requerida');
  }

  try {
    const hoja = workbook.Sheets[workbook.SheetNames[0]];
    if (!hoja) throw new Error('sin hoja');

    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '' });

    // Validación estructural: la hoja debe llegar hasta la Columna U (índice 20)
    const anchoMax = Math.max(0, ...filas.map((f) => f.length));
    if (filas.length < 2 || anchoMax <= COL_SALIDA) {
      throw new Error('estructura incompleta');
    }

    const resultados = [];
    const excluidos = []; // Desglose aparte: filas descartadas (con salida no vacía)

    // Se omite la fila 0 (encabezados) explícitamente
    for (let i = 1; i < filas.length; i++) {
      const fila = filas[i];
      const valorH = fila[COL_TURNO];
      const valorI = fila[COL_ENTRADA];
      const valorU = fila[COL_SALIDA];

      // Filtro estricto: descartar filas con celdas vacías/undefined en H, I o U
      if (valorH === '' || valorH == null || valorI === '' || valorI == null || valorU === '' || valorU == null) {
        continue;
      }
      // Serial 0 / "0:00" de Excel equivale a "sin hora de salida"
      if (valorU === 0 || String(valorU).trim() === '0:00' || String(valorU).trim() === '00:00') {
        continue;
      }

      const turno = clasificarTurno(valorH);
      if (!turno) continue; // ignorar turnos no definidos

      const entradaMin = parseHoraAMinutos(valorI);
      const salidaMin = parseHoraAMinutos(valorU);

      const nombreCompleto = `${String(fila[1] ?? '').trim()} ${String(fila[0] ?? '').trim()}`.trim();
      const filaAuditoria = {
        numeroFila: i + 1,
        nombreCompleto,
        turno: `${turno.nombre} (${turno.rango})`,
        entrada: entradaMin !== null ? minutosATexto(entradaMin) : String(valorI),
        salida: salidaMin !== null ? minutosATexto(salidaMin) : String(valorU),
        // Datos internos necesarios para poder "aceptar" el registro después
        _turnoNombre: turno.nombre,
        _salidaMin: salidaMin,
        _baseMinutos: turno.baseMinutos,
        _cruzaMedianoche: turno.cruzaMedianoche,
      };

      // Texto que no sea hora válida -> descartar fila
      if (entradaMin === null || salidaMin === null) {
        excluidos.push({ ...filaAuditoria, motivo: 'Hora inválida' });
        continue;
      }

      // CANDADO SEGUNDO TURNO: salidas mayores a las 17:30 se asumen
      // como error del reloj biométrico (ej. 18:02, 22:00) y se
      // descartan silenciosamente del cálculo y del desglose.
      if (turno.nombre === 'Segundo Turno' && salidaMin > 17 * 60 + 30) {
        excluidos.push({ ...filaAuditoria, motivo: 'Salida mayor a 17:30' });
        continue;
      }

      // RESTRICCIÓN PRIMER TURNO: si la salida registrada se marca
      // por encima de las 09:30, la fila se descarta del procesamiento.
      if (turno.nombre === 'Primer Turno' && salidaMin > 9 * 60 + 30) {
        excluidos.push({ ...filaAuditoria, motivo: 'Salida mayor a 09:30' });
        continue;
      }

      // --- Diferencia exacta en minutos entre la salida real y la hora base ---
      // Turno 22:00-05:00: se suma un "día" (1440 min) a la salida para que
      // no produzca números negativos al cruzar la medianoche.
      const salidaCalc = turno.cruzaMedianoche ? salidaMin + 1440 : salidaMin;
      const baseCalc = turno.cruzaMedianoche ? turno.baseMinutos + 1440 : turno.baseMinutos;
      const minutosExtra = salidaCalc - baseCalc;

      const extra = minutosExtra > 0 ? redondearHorasExtra(minutosExtra) : 0;

      // Mínimo: solo se muestran trabajadores con horas extras asignadas > 0.
      // Quienes no alcanzan el mínimo se omiten por completo
      // (ni del total, ni del desglose general, ni de excluidos).
      if (extra === 0) continue;

      resultados.push({
        numeroFila: i + 1, // fila original del Excel (1-based) para auditoría
        nombreCompleto: `${String(fila[1] ?? '').trim()} ${String(fila[0] ?? '').trim()}`.trim(), // Columnas B y A
        turno: `${turno.nombre} (${turno.rango})`,
        entrada: minutosATexto(entradaMin),
        salida: minutosATexto(salidaMin),
        minutos: minutosExtra,
        horasExtra: extra,
      });
    }

    const totalHorasExtra = resultados.reduce((acc, r) => acc + r.horasExtra, 0);
    return { filas: resultados, total: totalHorasExtra, excluidos };
  } catch {
    throw new Error('Error: El archivo no es válido o no tiene la estructura requerida');
  }
}
