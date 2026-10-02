import { useState } from 'react';
import { procesarArchivoExcel, redondearHorasExtra } from './logic/horasExtras.js';
import TablaResumen from './components/TablaResumen.jsx';
import TablaExcluidos from './components/TablaExcluidos.jsx';
import './styles.css';

export default function App() {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState(null);

  const handleArchivo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setResultado(null);
    setCargando(true);

    // Pequeña demora para permitir que el spinner se renderice antes del
    // procesamiento bloqueante del Excel.
    setTimeout(async () => {
      try {
        const res = await procesarArchivoExcel(file);
        if (res.filas.length === 0) {
          setError('No se encontraron registros válidos con la estructura de turnos esperada.');
        } else {
          setResultado(res);
        }
      } catch (err) {
        setError(err.message || 'Error: El archivo no es válido o no tiene la estructura requerida');
      } finally {
        setCargando(false);
      }
    }, 100);
  };

  // Acepta manualmente un registro descartado: se recalcula su hora extra
  // con las reglas normales y se mueve al resultado general.
  const aceptarExcluido = (filaExcluida) => {
    if (filaExcluida._salidaMin === null || filaExcluida._salidaMin === undefined) {
      window.alert('Este registro no tiene una hora de salida válida y no se puede validar.');
      return;
    }
    const confirmado = window.confirm(
      `¿Validar el registro de la fila ${filaExcluida.numeroFila} (${filaExcluida.nombreCompleto})? Pasará al desglose general y sumará horas extras.`
    );
    if (!confirmado) return;

    const salidaCalc = filaExcluida._cruzaMedianoche ? filaExcluida._salidaMin + 1440 : filaExcluida._salidaMin;
    const baseCalc = filaExcluida._cruzaMedianoche ? filaExcluida._baseMinutos + 1440 : filaExcluida._baseMinutos;
    const minutosExtra = salidaCalc - baseCalc;
    const extra = minutosExtra > 0 ? redondearHorasExtra(minutosExtra) : 0;

    setResultado((prev) => ({
      filas: [...prev.filas, { ...filaExcluida, minutos: Math.max(0, minutosExtra), horasExtra: extra }],
      total: prev.total + extra,
      excluidos: prev.excluidos.filter((e) => e !== filaExcluida),
    }));
  };

  return (
    <div className="contenedor">
      <h1>Calculadora de Horas Extras</h1>
      <p className="descripcion">
        Sube un archivo .xlsx para calcular automáticamente las horas extras.
      </p>

      <input type="file" accept=".xlsx,.xls" onChange={handleArchivo} />

      {cargando && (
        <div className="estado-carga">
          <div className="spinner"></div>
          <span>Procesando documento...</span>
        </div>
      )}

      {error && <div className="alerta-error">{error}</div>}

      {resultado && !cargando && (
        <>
          <TablaResumen resultado={resultado} />
          <TablaExcluidos excluidos={resultado.excluidos} onAceptar={aceptarExcluido} />
        </>
      )}
    </div>
  );
}
