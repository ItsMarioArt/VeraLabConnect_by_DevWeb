// Odontograma de dientes permanentes en numeración FDI, visto como lo ve el dentista:
// a la izquierda el lado derecho del paciente (cuadrantes 1 y 4).
const posiciones = [8, 7, 6, 5, 4, 3, 2, 1];
export const ARCADAS = [
  { nombre: 'Superior', dientes: [...posiciones.map((p) => 10 + p), ...posiciones.toReversed().map((p) => 20 + p)] },
  { nombre: 'Inferior', dientes: [...posiciones.map((p) => 40 + p), ...posiciones.toReversed().map((p) => 30 + p)] },
];

/** Selección de piezas; `valor` es un arreglo de números FDI. */
export function SelectorDientes({ id, valor, alCambiar, invalido, deshabilitado, describedBy }) {
  const elegidos = new Set(valor);
  const alternar = (n) => alCambiar([...(elegidos.has(n) ? valor.filter((x) => x !== n) : [...valor, n])].sort((a, b) => a - b));

  return (
    <div id={id} role="group" aria-labelledby={`${id}-etiqueta`} aria-describedby={describedBy} className={`dientes${invalido ? ' is-invalid' : ''}`}>
      {ARCADAS.map((arcada) => (
        <div key={arcada.nombre} className="arcada">
          <span className="nombre-arcada">{arcada.nombre}</span>
          <div className="fila-dientes">
            {/* Dos mitades: la línea entre ellas es la línea media de la boca. */}
            {[arcada.dientes.slice(0, 8), arcada.dientes.slice(8)].map((mitad) => (
              <div key={mitad[0]} className="mitad">
                {mitad.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="diente"
                    aria-pressed={elegidos.has(n)}
                    aria-label={`Diente ${n}`}
                    disabled={deshabilitado}
                    onClick={() => alternar(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
