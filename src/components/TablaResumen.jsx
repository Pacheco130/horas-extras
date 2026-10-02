import { useState } from 'react';
import { TURNOS } from '../logic/horasExtras.js';

// Vista resumida: total de horas extras por cada turno.
// Al hacer clic en un turno se muestra el desglose de sus filas.
export default function TablaResumen({ resultado }) {
  // Turno actualmente expandido (null = ninguno)
  const [turnoAbierto, setTurnoAbierto] = useState(null);

  // Agrupar filas por el nombre de turno
  const grupos = {};
  for (const fila of resultado.filas) {
    if (!grupos[fila.turno]) grupos[fila.turno] = [];
    grupos[fila.turno].push(fila);
  }

  // Ordenar siempre: Primer Turno, Segundo Turno, Tercer Turno
  const nombresTurnos = Object.keys(grupos).sort((a, b) => {
    const idxA = TURNOS.findIndex((t) => a.startsWith(t.nombre));
    const idxB = TURNOS.findIndex((t) => b.startsWith(t.nombre));
    return idxA - idxB;
  });

  return (
    <div>
      <table className="tabla">
        <thead>
          <tr>
            <th>Turno</th>
            <th>Total Horas Extras</th>
          </tr>
        </thead>
        <tbody>
          {nombresTurnos.map((nombre) => {
            const subtotal = grupos[nombre].reduce((acc, f) => acc + f.horasExtra, 0);
            return (
              <tr
                key={nombre}
                className="fila-clickeable"
                onClick={() => setTurnoAbierto(turnoAbierto === nombre ? null : nombre)}
              >
                <td>{nombre} {turnoAbierto === nombre ? '▲' : '▼'}</td>
                <td>{subtotal}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td className="total-label">Total General</td>
            <td className="total-valor">{resultado.total}</td>
          </tr>
        </tfoot>
      </table>

      {turnoAbierto && (
        <div className="desglose">
          <h3>Desglose — {turnoAbierto}</h3>
          <table className="tabla">
            <thead>
              <tr>
                <th>Fila Excel</th>
                <th>Nombre Completo</th>
                <th>Entrada</th>
                <th>Hora Salida</th>
                <th>Hora Extra</th>
              </tr>
            </thead>
            <tbody>
              {grupos[turnoAbierto].map((f, idx) => (
                <tr key={idx}>
                  <td>{f.numeroFila}</td>
                  <td>{f.nombreCompleto}</td>
                  <td>{f.entrada}</td>
                  <td>{f.salida}</td>
                  <td>{f.horasExtra}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
