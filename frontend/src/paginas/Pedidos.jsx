import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Button, Form, Pagination, Spinner, Table } from 'react-bootstrap';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api, POLLING_MS } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { textoPiezas } from '../componentes/FormularioPedido.jsx';
import { GuiaEstados } from '../componentes/GuiaEstados.jsx';
import { dinero, fecha, fechaSolo } from '../formato.js';
import { esAdmin, useSesion } from '../sesion.js';

const FILTROS = [
  ['', 'Todos'],
  ['RECIBIDO', 'Recibidos'],
  ['EN_DISENO', 'En diseño'],
  ['EN_FABRICACION', 'En fabricación'],
  ['TERMINADO', 'Terminados'],
  ['ENTREGADO', 'Entregados'],
  ['CANCELADO', 'Cancelados'],
];

export function Pedidos() {
  const { data: usuario } = useSesion();
  const admin = esAdmin(usuario);
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const filtros = {
    estado: params.get('estado') ?? '',
    q: params.get('q') ?? '',
    consultorio_id: params.get('consultorio_id') ?? '',
    pagina: Number(params.get('pagina') ?? 1),
  };
  const cambiar = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'pagina') p.delete('pagina');
    setParams(p, { replace: true });
  };

  const { data, error, isPending, isFetching } = useQuery({
    queryKey: ['pedidos', filtros],
    queryFn: () => api('/pedidos', { consulta: { ...filtros, por_pagina: 20 } }),
    refetchInterval: POLLING_MS,
    placeholderData: keepPreviousData,
  });
  const consultorios = useQuery({ queryKey: ['consultorios'], queryFn: () => api('/consultorios'), enabled: admin });
  const paginas = data ? Math.max(1, Math.ceil(data.total / data.por_pagina)) : 1;
  const filtrando = filtros.estado || filtros.q || filtros.consultorio_id;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Pedidos</h1>
          <p>{admin ? 'Todos los consultorios' : usuario.consultorio?.nombre}</p>
        </div>
        <Button as={Link} to="/pedidos/nuevo">Nuevo pedido</Button>
      </div>

      <Form className="d-flex flex-wrap gap-2 mb-3" role="search" onSubmit={(e) => e.preventDefault()}>
        <Form.Select aria-label="Estado" value={filtros.estado} onChange={(e) => cambiar('estado', e.target.value)} style={{ maxWidth: '12rem' }}>
          {FILTROS.map(([v, t]) => (
            <option key={v} value={v}>{t}</option>
          ))}
        </Form.Select>
        {admin && (
          <Form.Select aria-label="Consultorio" value={filtros.consultorio_id} onChange={(e) => cambiar('consultorio_id', e.target.value)} style={{ maxWidth: '16rem' }}>
            <option value="">Todos los consultorios</option>
            {consultorios.data?.consultorios.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </Form.Select>
        )}
        <Form.Control
          type="search"
          placeholder="Buscar por paciente"
          aria-label="Buscar por paciente"
          defaultValue={filtros.q}
          onChange={(e) => cambiar('q', e.target.value.trim())}
          style={{ maxWidth: '18rem' }}
        />
        {isFetching && !isPending && <Spinner size="sm" className="align-self-center" aria-label="Actualizando" />}
      </Form>

      <ErrorAlerta error={error} />
      <div className="tabla-vl">
        {isPending ? (
          <div className="vacio"><Spinner size="sm" /> Cargando pedidos…</div>
        ) : !data?.pedidos.length ? (
          <div className="vacio">
            <strong>{filtrando ? 'Ningún pedido coincide con el filtro' : 'Todavía no hay pedidos'}</strong>
            {filtrando ? 'Prueba con otro estado o borra la búsqueda.' : <>Crea el primero con <Link to="/pedidos/nuevo">Nuevo pedido</Link>.</>}
          </div>
        ) : (
          <Table responsive hover className="mb-0">
            <thead>
              <tr>
                <th>Folio</th>
                <th>Paciente</th>
                <th>Trabajo</th>
                {admin && <th>Consultorio</th>}
                <th>Avance</th>
                <th>Entrega solicitada</th>
                <th className="text-end">Precio</th>
              </tr>
            </thead>
            <tbody>
              {data.pedidos.map((p) => (
                <tr key={p.id} className="fila-enlace" onClick={() => navegar(`/pedidos/${p.id}`)}>
                  <td className="text-nowrap">
                    <Link to={`/pedidos/${p.id}`} onClick={(e) => e.stopPropagation()}>{p.folio}</Link>
                    <div className="small texto-suave">{fecha(p.creado_en)}</div>
                  </td>
                  <td>{p.paciente}</td>
                  <td>
                    {p.tipo_protesis.nombre}
                    {p.arcada_total ? (
                      <div className="small texto-suave">{textoPiezas(p)}</div>
                    ) : (
                      p.piezas.length > 0 && <div className="small texto-suave">Piezas {textoPiezas(p)}</div>
                    )}
                  </td>
                  {admin && <td>{p.consultorio.nombre}</td>}
                  <td><GuiaEstados estado={p.estado.clave} nombre={p.estado.nombre} /></td>
                  <td>{fechaSolo(p.fecha_entrega_solicitada)}</td>
                  <td className="text-end cifra">{dinero(p.precio_venta)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>

      {paginas > 1 && (
        <Pagination className="mt-3">
          <Pagination.Prev disabled={filtros.pagina <= 1} onClick={() => cambiar('pagina', filtros.pagina - 1)}>Anterior</Pagination.Prev>
          <Pagination.Item active>{filtros.pagina} de {paginas}</Pagination.Item>
          <Pagination.Next disabled={filtros.pagina >= paginas} onClick={() => cambiar('pagina', filtros.pagina + 1)}>Siguiente</Pagination.Next>
        </Pagination>
      )}
    </>
  );
}
