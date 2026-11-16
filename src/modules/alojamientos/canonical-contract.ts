import { readFileSync } from 'fs';
import { join } from 'path';
import { parse } from 'yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { createHash, randomUUID } from 'crypto';
import Decimal from 'decimal.js';
export const canonicalContract = parse(
  readFileSync(
    join(process.cwd(), 'contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml'),
    'utf8',
  ),
);
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: 'canonical', components: canonicalContract.components });
export class CanonicalProblem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: any = {},
  ) {
    super(message);
  }
}
export function problem(status: number, code: string, message: string, extra: any = {}): never {
  throw new CanonicalProblem(status, code, message, extra);
}
export const uid = () => randomUUID();
export function stable(value: any): string {
  return JSON.stringify(
    Array.isArray(value)
      ? value.map((v) => JSON.parse(stable(v)))
      : value && typeof value === 'object'
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((k) => [k, JSON.parse(stable(value[k]))]),
          )
        : value,
  );
}
export const digest = (v: any) => createHash('sha256').update(stable(v)).digest('hex');
export const money = (v: any) =>
  new Decimal(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
export const localToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export const localInstant = (date: string, time = '14:00') =>
  new Date(date + 'T' + time + ':00-05:00');
export const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function dates(start: string, end: string, past = false) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start || '') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end || '') ||
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end))
  )
    problem(422, 'VALIDATION_FAILED', 'Fechas inválidas');
  const count = (Date.parse(end) - Date.parse(start)) / 86400000;
  if (
    new Date(start).toISOString().slice(0, 10) !== start ||
    new Date(end).toISOString().slice(0, 10) !== end ||
    count < 1 ||
    count > 30 ||
    (!past && start < localToday())
  )
    problem(422, 'VALIDATION_FAILED', 'Estancia de 1 a 30 noches desde hoy en Guayaquil');
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10),
  );
}
export function validDocument(type: string, v: string) {
  if (type === 'RUC') return /^\d{13}$/.test(v || '');
  if (type === 'PASAPORTE') return /^[A-Z0-9]{6,12}$/.test(v || '');
  if (type !== 'CEDULA' || !/^\d{10}$/.test(v || '')) return false;
  const sum = [...v.slice(0, 9)].reduce((s, c, i) => {
    let n = +c * (i % 2 ? 1 : 2);
    if (n > 9) n -= 9;
    return s + n;
  }, 0);
  return (10 - (sum % 10)) % 10 === +v[9];
}
function resolve(s: any) {
  return s.$ref ? canonicalContract.components.schemas[s.$ref.split('/').pop()] : s;
}
function props(s: any): any {
  s = resolve(s);
  return Object.assign(
    {},
    s.properties || {},
    ...(s.allOf || []).map(props),
    ...(s.oneOf || []).map(props),
  );
}
function rejectUnknown(s: any, v: any) {
  s = resolve(s);
  if (Array.isArray(v)) {
    if (s.items) for (const x of v) rejectUnknown(s.items, x);
    return;
  }
  if (!v || typeof v !== 'object') return;
  const p = props(s);
  for (const [k, x] of Object.entries(v)) {
    if (!p[k]) problem(400, 'VALIDATION_FAILED', 'Campo desconocido: ' + k);
    rejectUnknown(p[k], x);
  }
}
export function validateCanonical(name: string, value: any) {
  const validator = ajv.getSchema('canonical#/components/schemas/' + name);
  if (!validator(value))
    problem(400, 'VALIDATION_FAILED', 'La petición no cumple el contrato', {
      invalid_params: validator.errors
        .slice(0, 20)
        .map((e) => ({ name: e.instancePath || 'body', reason: e.message })),
    });
  rejectUnknown(canonicalContract.components.schemas[name], value);
}
export function page(data: any[], query: any = {}) {
  const page = Number(query.page || 1),
    limit = Number(query.limit || 10);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 50)
    problem(400, 'VALIDATION_FAILED', 'Paginación inválida');
  return {
    metadata: {
      total_results: data.length,
      page,
      limit,
      total_pages: Math.ceil(data.length / limit),
      has_next: page * limit < data.length,
    },
    data: data.slice((page - 1) * limit, page * limit),
  };
}
