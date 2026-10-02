import { useState } from 'react';
import { TURNOS } from '../logic/horasExtras.js';

// Desglose aparte: personas que NO cumplieron los requisitos para
// tomarse en cuenta en el desglose general (excluye las filas sin
// hora de salida, que ya se ignoran en la extracción).
export default function TablaExcluidos({ excluidos, onAceptar }) {
  const [abierto, setAbierto] = useState(false);
  if (!excluidos || excluidos.length === 0) return null;

  // Agrupar por turno manteniendo el orden oficial
  const grupos = {};
  for (const e of excluidos) {
    if (!grupos[e.turno]) grupos[e.turno] = [];
    grupos[e.turno].push(e);
  }
  const nombresTurnos = Object.keys(grupos).sort((a, b) => {
    const idxA = TURNOS.findIndex((t) => a.startsWith(t.nombre));
    const idxB = TURNOS.findIndex((t) => b.startsWith(t.nombre));
    return idxA - idxB;
  });

  return (
    <div className="desglose">
      <h3
        className="fila-clickeable"
        onClick={() => setAbierto(!abierto)}
      >
        {abierto ? '▲' : '▼'} No tomados en cuenta (requisitos no cumplidos) — {excluidos.length} registro(s)
      </h3>
      {abierto && (
        <>
      {nombresTurnos.map((turno) => (
        <div key={turno}>
          <h4 className="subtitulo-turno">{turno} — {grupos[turno].length} registro(s)</h4>
          <table className="tabla">
            <thead>
              <tr>
                <th>Fila Excel</th>
                <th>Nombre Completo</th>
                <th>Hora Salida</th>
                <th>Motivo</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {grupos[turno].map((f, idx) => (
                <tr key={idx}>
                  <td>{f.numeroFila}</td>
                  <td>{f.nombreCompleto}</td>
                  <td>{f.salida}</td>
                  <td>{f.motivo}</td>
                  <td>
                    <button className="btn-aceptar" onClick={() => onAceptar(f)}>
                      Aceptar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
        </>
      )}
    </div>
  );
}
