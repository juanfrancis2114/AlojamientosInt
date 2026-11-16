import Decimal from 'decimal.js';
import { useResource } from '../useResource';
import { DataTable, ResourceState } from './Shared';
import { money } from '../utils';
export default function Income() {
  const resource = useResource('admin/integracion/reservas', { pollMs: 30000 });
  const months = new Map();
  for (const row of resource.data?.data || []) {
    if (!['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'].includes(row.status)) continue;
    const o = row.canonical,
      key = o.checkinFecha.slice(0, 7),
      taxes = new Decimal(o.desgloseFiscal?.ivaValor || 0).plus(
        o.desgloseFiscal?.tasaMunicipal || 0,
      );
    const m = months.get(key) || {
      id: key,
      month: key,
      count: 0,
      total: new Decimal(0),
      taxes: new Decimal(0),
      net: new Decimal(0),
    };
    m.count++;
    m.total = m.total.plus(o.total);
    m.taxes = m.taxes.plus(taxes);
    m.net = m.net.plus(new Decimal(o.total).minus(taxes));
    months.set(key, m);
  }
  return (
    <>
      <h2>Importes de reservas</h2>
      <p className="muted">
        Agrupados por mes de llegada. Importes acordados de reservas vigentes y completadas; no
        representan una conciliación bancaria. Se excluyen canceladas. No se inventa una comisión de
        intermediación.
      </p>
      <ResourceState resource={resource}>
        <DataTable
          rows={[...months.values()].sort((a, b) => b.month.localeCompare(a.month))}
          columns={[
            { key: 'month', label: 'Mes de llegada' },
            { key: 'count', label: 'Estancias' },
            { key: 'total', label: 'Total acordado', render: (r) => money(r.total.toFixed(2)) },
            {
              key: 'taxes',
              label: 'IVA + tasa municipal',
              render: (r) => money(r.taxes.toFixed(2)),
            },
            { key: 'net', label: 'Importe sin impuestos', render: (r) => money(r.net.toFixed(2)) },
          ]}
        />
      </ResourceState>
    </>
  );
}
