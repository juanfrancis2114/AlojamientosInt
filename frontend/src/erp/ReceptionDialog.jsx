import { useState } from 'react';
import { api } from '../api';
import { useBooking } from '../context';
import { ActionButton, AsyncForm, Modal } from '../components';
import { dateLabel } from './Shared';
import { money } from '../utils';

export default function ReceptionDialog({ selected, onClose }) {
  const { order: o, action } = selected;
  const checkin = action === 'checkin';
  const { refresh, notify } = useBooking();
  const [suggestion, setSuggestion] = useState(null);
  const reserved = o.canonical.ocupantes.adultos + (o.canonical.ocupantes.ninos || 0);
  const [count, setCount] = useState(String(reserved));
  const [verified, setVerified] = useState(false);
  const [notes, setNotes] = useState('');
  const [charges, setCharges] = useState([]);
  const [method, setMethod] = useState('EFECTIVO');
  const [dirty, setDirty] = useState(false);
  const excess = Number(count) > reserved;
  const doc = o.customer_details.documento;
  const docType =
    { CEDULA: 'Cédula', RUC: 'RUC', PASAPORTE: 'Pasaporte' }[
      o.canonical.huespedTitular.tipoDocumento
    ] || 'Documento del titular';
  const cents = (v) =>
    /^\d{1,4}([.,]\d{1,2})?$/.test(v)
      ? Number(v.replace(',', '.').split('.')[0]) * 100 +
        Number((v.replace(',', '.').split('.')[1] || '').padEnd(2, '0'))
      : 0;
  const extra = charges.reduce((sum, l) => sum + cents(l.price) * Number(l.quantity || 0), 0);
  const close = () => {
    if (!dirty || window.confirm('¿Cerrar y descartar los datos escritos?')) onClose();
  };
  const update = (id, field, value) => {
    setDirty(true);
    setCharges((lines) => lines.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };
  return (
    <Modal onClose={close}>
      <div className="reception-heading">
        <p className="eyebrow dark">RECEPCIÓN · KAWSAY</p>
        <h2 className="modal-title">{checkin ? 'Check-in presencial' : 'Registrar check-out'}</h2>
        <p>
          {o.locator} · {o.canonical.huespedTitular.nombreCompleto}
        </p>
      </div>
      <dl className="reception-summary">
        <div>
          <dt>Alojamiento</dt>
          <dd>{o.accommodation_details.nombre}</dd>
        </div>
        <div>
          <dt>Estancia</dt>
          <dd>
            {dateLabel(o.checkin)} → {dateLabel(o.checkout)}
          </dd>
        </div>
        <div>
          <dt>Habitación / unidad asignada</dt>
          <dd>
            {(o.unitCount===1?o.accommodation_details.nombre:o.rooms?.map((r) => r.number).join(', ')) ||
              o.canonical.habitacionAsignada ||
              'Consultar asignación en habitaciones'}
          </dd>
        </div>
        <div>
          <dt>Total acordado · incluye impuestos</dt>
          <dd>{money(o.total_price)}</dd>
        </div>
      </dl>
      <AsyncForm
        id="reception-form"
        onSubmit={async () => {
          if (!verified) throw Error('Completa la verificación presencial.');
          let body;
          if (checkin) {
            if (!doc || !/^\d+$/.test(count) || Number(count) < 1 || excess)
              throw Error(
                'Registra entre 1 y los huéspedes reservados. Los adicionales necesitan otra reserva.',
              );
            body = { huespedes_reales: Number(count), observaciones: notes || undefined };
          } else {
            const lines = charges.filter((l) => l.item.trim() || l.price);
            if (
              lines.some(
                (l) =>
                  !l.item.trim() ||
                  !/^\d{1,3}$/.test(l.quantity) ||
                  Number(l.quantity) < 1 ||
                  Number(l.quantity) > 100 ||
                  cents(l.price) < 1,
              )
            )
              throw Error(
                'Revisa los consumos: producto, cantidad de 1 a 100 y precio de 0,01 a 9999,99.',
              );
            body = {
              consumosMinibar: lines.map((l) => ({
                item: l.item.trim(),
                cantidad: Number(l.quantity),
                precio: (cents(l.price) / 100).toFixed(2),
              })),
              metodoPagoConsumos: method,
              llavesRecibidas: verified,
              observaciones: notes || undefined,
            };
          }
          const result = await api('admin/integracion/reservas/' + o.order_id + '/' + action, body);
          onClose();
          refresh();
          notify(
            checkin
              ? 'Llegada registrada. Revisa el estado de notificación a Booking.'
              : 'Salida registrada. Unidad en preparación. Consumos registrados: ' +
                  money(result.consumosAdicionales),
          );
        }}
      >
        {checkin ? (
          <>
            <div className="form-grid">
              <label>
                {docType}
                <input
                  className="form-control"
                  name="documento_titular"
                  value={doc || ''}
                  placeholder="Sin identificación registrada"
                  readOnly
                />
              </label>
              <label>
                Huéspedes presentes
                <input
                  className="form-control"
                  name="huespedes_reales"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength="2"
                  value={count}
                  onChange={(e) => {
                    setDirty(true);
                    setCount(e.target.value.replace(/\D/g, ''));
                  }}
                  required
                />
                <small>Reservados: {reserved}</small>
              </label>
            </div>
            {!doc && (
              <p className="error" role="alert">
                Sin identificación registrada. Verifica la ficha del huésped antes de continuar.
              </p>
            )}
            {excess && (
              <div className="notice" role="status">
                <strong>Llegaron {Number(count) - reserved} huéspedes adicionales.</strong>
                <p>
                  Esta reserva cubre {reserved}. Consulta disponibilidad y crea otra reserva con su
                  propio precio y condiciones. No se aplica una multa automática.
                </p>
                <ActionButton
                  className="button outline"
                  type="button"
                  onClick={async () => {
                    setSuggestion(null);
                    const result = await api('availability', {
                      accommodation: o.accommodation_details.id,
                      checkin: o.checkin,
                      checkout: o.checkout,
                      guests: {
                        number_of_adults: Number(count) - reserved,
                        number_of_rooms: 1,
                        children: [],
                      },
                    });
                    setSuggestion(result.data);
                  }}
                >
                  Consultar otra habitación
                </ActionButton>
                {suggestion && (
                  <p>
                    {suggestion.available
                      ? 'Hay una opción desde ' +
                        money(suggestion.products[0].total_price) +
                        ' por la estancia. El huésped debe completar una nueva reserva desde su cuenta o Booking.'
                      : 'No hay una unidad disponible para esa ocupación y fechas. Consulta otro alojamiento.'}
                  </p>
                )}
              </div>
            )}
            <label>
              Observaciones (opcional)
              <textarea
                className="form-control"
                name="observaciones"
                value={notes}
                maxLength="500"
                onChange={(e) => {
                  setDirty(true);
                  setNotes(e.target.value);
                }}
              />
              <small>{notes.length}/500</small>
            </label>
          </>
        ) : (
          <>
            {Date.now() > Date.parse(o.checkout + 'T11:00:00-05:00') && (
              <p className="notice">
                La hora prevista de salida ya pasó. Revisa la entrega; no se calcula un recargo
                automático.
              </p>
            )}
            <h3>1. Revisar consumos adicionales</h3>
            <p className="muted">
              Opcional. Registra únicamente consumos acordados; este formulario no realiza cobros
              bancarios.
            </p>
            {charges.map((l) => (
              <div className="checkout-charge" key={l.id}>
                <label>
                  Producto
                  <input
                    className="form-control"
                    maxLength="80"
                    value={l.item}
                    onChange={(e) => update(l.id, 'item', e.target.value)}
                  />
                </label>
                <label>
                  Cantidad
                  <input
                    className="form-control"
                    inputMode="numeric"
                    maxLength="3"
                    value={l.quantity}
                    onChange={(e) => update(l.id, 'quantity', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label>
                  Precio unitario
                  <input
                    className="form-control"
                    inputMode="decimal"
                    maxLength="7"
                    value={l.price}
                    onChange={(e) => {
                      if (/^\d{0,4}([.,]\d{0,2})?$/.test(e.target.value))
                        update(l.id, 'price', e.target.value);
                    }}
                  />
                </label>
                <button
                  type="button"
                  aria-label={'Eliminar consumo ' + (l.item || 'vacío')}
                  onClick={() => setCharges((lines) => lines.filter((x) => x.id !== l.id))}
                >
                  Quitar
                </button>
              </div>
            ))}
            <button
              type="button"
              className="button outline"
              disabled={charges.length >= 50}
              onClick={() => {
                setDirty(true);
                setCharges((lines) => [
                  ...lines,
                  { id: crypto.randomUUID(), item: '', quantity: '1', price: '' },
                ]);
              }}
            >
              + Agregar consumo
            </button>
            <p>
              <strong>Total adicional: {money(extra / 100)}</strong>
            </p>
            <label>
              Método de liquidación
              <select
                className="form-select"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option value="EFECTIVO">Efectivo</option>
                <option value="TARJETA_REGISTRADA">Tarjeta registrada · cobro en recepción</option>
                <option value="CARGO_A_RESERVA">Cargo a la reserva</option>
              </select>
            </label>
            <label>
              2. Observaciones de salida (opcional)
              <textarea
                className="form-control"
                maxLength="500"
                value={notes}
                onChange={(e) => {
                  setDirty(true);
                  setNotes(e.target.value);
                }}
              />
              <small>{notes.length}/500</small>
            </label>
            <p className="notice">
              Al confirmar se revoca el acceso, la estancia queda completada y la unidad pasa a
              preparación. Las noches restantes se liberan, pero la unidad necesita limpieza e
              inspección para volver a venderse.
            </p>
          </>
        )}
        <label className="reception-verification">
          <input
            type="checkbox"
            required
            checked={verified}
            onChange={(e) => {
              setDirty(true);
              setVerified(e.target.checked);
            }}
          />
          {checkin
            ? 'Verifiqué el documento físico del titular y entregué el acceso.'
            : 'Recibí las llaves o tarjetas de acceso y revisé la cuenta.'}
        </label>
        <p className="muted">Entrada desde las 14:00 · salida hasta las 11:00 · hora de Ecuador.</p>
        <button className="button primary" disabled={!verified || (checkin && (!doc || excess))}>
          {checkin
            ? 'Confirmar llegada y notificar a Booking'
            : 'Confirmar salida y enviar a preparación'}
        </button>
      </AsyncForm>
    </Modal>
  );
}
