import ReceptionDialog from './ReceptionDialog';
import Rooms from './Rooms';
import Income from './Income';
import { useState } from 'react';
import { api } from '../api';
import { useBooking } from '../context';
import { useResource } from '../useResource';
import { AsyncForm, ActionButton } from '../components';
import { DataTable, ResourceState, Status } from './Shared';
import { initialDates } from '../utils';

function Reception() {
  const resource = useResource('admin/integracion/reservas', { pollMs: 15000 });
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const { refresh } = useBooking();
  return (
    <>
      <h2>Recepcion de huespedes</h2>
      <p className="muted">
        Busca el codigo de reserva, nombre o correo. Confirma el ingreso solo cuando el huesped se
        presente y entregues la habitacion.
      </p>
      <button className="button outline" onClick={refresh}>
        Actualizar reservas
      </button>
      <div className="reception-filters" aria-label="Filtrar reservas">
        {Object.entries({
          ALL: 'Todas',
          CONFIRMED: 'Pendientes de llegada',
          CHECKED_IN: 'Hospedados',
          CHECKED_OUT: 'Completadas',
          CANCELLED: 'Canceladas',
        }).map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}{' '}
            <span>
              {(resource.data?.data || []).filter((o) => key === 'ALL' || o.status === key).length}
            </span>
          </button>
        ))}
      </div>
      <p className="muted">
        Actualización automática cada 15 segundos mientras esta pantalla está visible.
      </p>
      <ResourceState resource={resource}>
        <DataTable
          rows={(resource.data?.data || [])
            .filter((o) => filter === 'ALL' || o.status === filter)
            .map((o) => ({
              ...o,
              guestName: o.canonical.huespedTitular.nombreCompleto,
              guestEmail: o.customer_details.email,
            }))}
          columns={[
            { key: 'locator', label: 'Codigo de reserva' },
            {
              key: 'guest',
              label: 'Huesped',
              render: (o) =>
                o.canonical.huespedTitular.nombreCompleto + ' · ' + o.customer_details.email,
            },
            { key: 'hotel', label: 'Alojamiento', render: (o) => o.accommodation_details.nombre },
            { key: 'checkin', label: 'Entrada' },
            { key: 'checkout', label: 'Salida' },
            {
              key: 'status',
              label: 'Estado',
              render: (o) => (
                <>
                  <Status value={o.status} />
                  {!o.customer_details.documento && (
                    <small className="error d-block">Sin identificación registrada</small>
                  )}
                  {o.cancellation && (
                    <small className="d-block">
                      Cancelada por: {o.cancellation.requested_by}
                      <br />
                      {o.cancellation.reason || 'Sin motivo registrado'}
                    </small>
                  )}
                </>
              ),
            },
          ]}
          searchPlaceholder="Buscar codigo, correo o nombre"
          renderActions={(o) => (
            <>
              {['CONFIRMED', 'CHECKED_IN'].includes(o.status) && (
                <button
                  onClick={() => {
                    setSelected({ order: o, action: 'checkin' });
                  }}
                >
                  {o.status === 'CHECKED_IN' ? 'Reintentar notificacion' : 'Registrar check-in'}
                </button>
              )}
              {o.status === 'CHECKED_IN' && (
                <button onClick={() => setSelected({ order: o, action: 'checkout' })}>
                  Registrar salida
                </button>
              )}
            </>
          )}
        />
      </ResourceState>
      {selected && (
        <ReceptionDialog
          key={selected.order.order_id + selected.action}
          selected={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
function Inventory() {
  const hotels = useResource('admin/accommodations');
  const [data, setData] = useState(null);
  const dates = initialDates();
  return (
    <>
      <h2>Disponibilidad por noche</h2>
      <AsyncForm
        onSubmit={async (form) => {
          const b = Object.fromEntries(new FormData(form));
          setData(
            await api(
              'admin/integracion/inventario/' +
                encodeURIComponent(b.hotel) +
                '?' +
                new URLSearchParams({ desde: b.desde, hasta: b.hasta }),
            ),
          );
        }}
      >
        <label>
          Alojamiento
          <select className="form-select" name="hotel" required>
            {(hotels.data?.data || []).map((h) => (
              <option key={h.id} value={h.id}>
                {h.nombre}
              </option>
            ))}
          </select>
        </label>
        <div className="form-grid">
          <label>
            Llegada
            <input
              className="form-control"
              name="desde"
              type="date"
              defaultValue={dates.checkin}
              required
            />
          </label>
          <label>
            Salida
            <input
              className="form-control"
              name="hasta"
              type="date"
              defaultValue={dates.checkout}
              required
            />
          </label>
        </div>
        <button className="button primary">Consultar inventario</button>
      </AsyncForm>
      {data && (
        <DataTable
          rows={data.noches || []}
          columns={[
            { key: 'fecha', label: 'Noche' },
            { key: 'disponibles', label: 'Habitaciones disponibles' },
            { key: 'reservadas', label: 'Reservadas' },
            { key: 'bloqueadas', label: 'Bloqueadas' },
          ]}
        />
      )}
    </>
  );
}
function Clients() {
  const [guest, setGuest] = useState(null);
  return (
    <>
      <h2>Ficha de huesped</h2>
      <p className="muted">
        Los huespedes de Booking se guardan en el microservicio de clientes. Las cuentas de acceso
        se administran en Usuarios.
      </p>
      <AsyncForm
        onSubmit={async (form) => {
          setGuest(null);
          const b = Object.fromEntries(new FormData(form));
          if (!b.email && !b.identificacion) throw Error('Escribe correo o identificacion');
          setGuest(await api('admin/integracion/clientes?' + new URLSearchParams(b)));
        }}
      >
        <label>
          Correo
          <input className="form-control" name="email" type="email" />
        </label>
        <label>
          Identificacion
          <input className="form-control" name="identificacion" maxLength="20" />
        </label>
        <button className="button primary">Buscar huesped</button>
      </AsyncForm>
      {guest && (
        <article className="notice">
          <h3>{guest.nombre}</h3>
          <p>
            {guest.email} · {guest.identificacion}
          </p>
          <small>Codigo de cliente: {guest.client_id}</small>
        </article>
      )}
    </>
  );
}
function Cleaning() {
  const resource = useResource('admin/integracion/limpieza', { pollMs: 15000 });
  const { refresh } = useBooking();
  return (
    <>
      <h2>Preparacion y limpieza</h2>
      <ResourceState resource={resource}>
        <DataTable
          rows={resource.data?.tasks || []}
          columns={[
            { key: 'hotel_id', label: 'Alojamiento' },
            { key: 'room_id', label: 'Habitacion' },
            { key: 'state', label: 'Estado' },
            { key: 'due_at', label: 'Entrega prevista' },
          ]}
          renderActions={(row) =>
            row.state !== 'COMPLETED' && (
              <ActionButton
                onClick={async () => {
                  await api('admin/integracion/limpieza', { id: row.id });
                  refresh();
                }}
              >
                Confirmar limpieza y desinfeccion
              </ActionButton>
            )
          }
        />
      </ResourceState>
    </>
  );
}
function Overview() {
  const resource = useResource('admin/integracion/estado', { pollMs: 15000 });
  const { refresh } = useBooking();
  return (
    <>
      <h2>Estado de integracion con Booking</h2>
      <button className="button outline" onClick={refresh}>
        Actualizar estado
      </button>
      <ResourceState resource={resource}>
        <p className="notice">
          Estado: {resource.data?.health?.status} · {resource.data?.health?.semaforo}
        </p>
        <ActionButton
          onClick={async () => {
            await api('admin/integracion/reintentar', {});
            refresh();
          }}
        >
          {'Reintentar avisos pendientes a Booking'}
        </ActionButton>
        <h3>Notificaciones de llegada</h3>
        <p className="muted">
          DELIVERED indica que Booking confirmo la notificacion. PENDING indica que sigue pendiente.
        </p>
        <DataTable
          rows={resource.data?.notificaciones || []}
          columns={[
            { key: 'order_id', label: 'Reserva' },
            { key: 'state', label: 'Notificacion' },
            { key: 'attempts', label: 'Intentos' },
            { key: 'last_error', label: 'Detalle' },
          ]}
        />
      </ResourceState>
    </>
  );
}
export default function Integration({ tab }) {
  return (
    <section className="erp-panel">
      {tab === 'reception' ? (
        <Reception />
      ) : tab === 'rooms' ? (
        <Rooms />
      ) : tab === 'income' ? (
        <Income />
      ) : tab === 'inventory' ? (
        <Inventory />
      ) : tab === 'clients' ? (
        <Clients />
      ) : tab === 'cleaning' ? (
        <Cleaning />
      ) : (
        <Overview />
      )}
    </section>
  );
}
