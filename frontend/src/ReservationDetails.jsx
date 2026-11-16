export default function ReservationDetails({ reservation: r }) {
  if (!r) return null;
  return <section aria-label="Detalle de la reserva" className="notice">
    <h3>Detalle de la reserva</h3>
    <dl>
      <dt>Alojamiento</dt><dd>{r.alojamiento || 'No informado'}</dd>
      <dt>Referencia del proveedor</dt><dd>{r.external_order_id || 'No informada'}</dd>
      <dt>Estado</dt><dd>{r.estado || 'No informado'}</dd>
      <dt>Habitaciones reservadas</dt><dd>{r.habitaciones ?? 'No informado'}</dd>
      <dt>Tipo de habitación</dt><dd>{r.tipoHabitacion || 'No informado'}</dd>
      <dt>Huéspedes</dt><dd>{r.adultos ?? 'No informado'} adultos · {r.ninos ?? 'No informado'} niños</dd>
      {!!r.edadesNinos?.length && <><dt>Edades de los niños</dt><dd>{r.edadesNinos.join(', ')}</dd></>}
      <dt>Estancia</dt><dd>{r.entrada} → {r.salida} · {r.noches ?? 'No informado'} noches</dd>
      <dt>Régimen</dt><dd>{r.regimen || 'No informado'}</dd>
      <dt>Modelo de pago</dt><dd>{r.modeloPago || 'No informado'}</dd>
    </dl>
  </section>;
}
