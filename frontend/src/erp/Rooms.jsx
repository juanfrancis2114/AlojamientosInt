import { useResource } from '../useResource';
import { DataTable, ResourceState, Status, dateLabel } from './Shared';

export default function Rooms() {
  const resource = useResource('admin/integracion/habitaciones', { pollMs: 15000 });
  const data = resource.data;
  const catalog = useResource('admin/accommodations');
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const rows = (data?.rooms || [])
    .filter((r) => r.active)
    .map((room) => {
      const hotelOrders = data.orders.filter((o) => o.alojamientoId === room.hotel_id);
      const assigned = data.assignments.filter((a) => a.room_id === room.id).map((a) => a.order_id);
      const upcoming = hotelOrders
        .filter(
          (o) =>
            assigned.includes(o.orderId) &&
            ['CONFIRMED', 'CHECKED_IN'].includes(o.estado) &&
            o.checkoutFecha >= today,
        )
        .sort((a, b) => a.checkinFecha.localeCompare(b.checkinFecha))[0];
      const readiness = data.readiness.find((r) => r.room_id === room.id);
      const hotelName =
        (catalog.data?.data || []).find((h) => h.id === room.hotel_id)?.nombre ||
        hotelOrders[0]?.alojamientoNombre ||
        room.hotel_id;
      return {
        ...room,
        hotelName,
        label:
          data.rooms.filter((r) => r.hotel_id === room.hotel_id && r.active).length === 1
            ? hotelName
            : 'Habitación ' + room.room_number,
        state: readiness?.state || 'READY',
        ready_at: readiness?.ready_at,
        upcoming,
        search: upcoming?.huespedTitular.nombreCompleto || '',
      };
    });
  return (
    <>
      <h2>Habitaciones y unidades físicas</h2>
      <p className="muted">
        El estado físico y las reservas por fecha son distintos. Una unidad en preparación no se
        ofrece hasta completar limpieza e inspección en Limpieza. Actualización automática cada 15
        segundos.
      </p>
      <ResourceState resource={resource}>
        <DataTable
          rows={rows}
          searchPlaceholder="Buscar habitación, alojamiento o huésped"
          columns={[
            { key: 'label', label: 'Habitación / unidad' },
            { key: 'hotelName', label: 'Alojamiento' },
            { key: 'type_code', label: 'Tipo reservado' },
            { key: 'state', label: 'Estado físico', render: (r) => <Status value={r.state} /> },
            {
              key: 'ready_at',
              label: 'Última preparación',
              render: (r) => (r.ready_at ? dateLabel(r.ready_at) : 'Sin fecha registrada'),
            },
            {
              key: 'upcoming',
              label: 'Próxima reserva / estancia actual',
              render: (r) =>
                r.upcoming ? (
                  <>
                    {r.upcoming.huespedTitular.nombreCompleto}
                    <br />
                    {dateLabel(r.upcoming.checkinFecha)} → {dateLabel(r.upcoming.checkoutFecha)}
                    <br />
                    <small>{r.upcoming.codigoReserva}</small>
                  </>
                ) : (
                  'Sin reserva asignada'
                ),
            },
          ]}
        />
      </ResourceState>
    </>
  );
}
