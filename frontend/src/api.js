export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
const pending = new Map();
let modeRequest;
export function integrationMode() {
  return (modeRequest ||= fetch('/api/v2/web/config', { credentials: 'same-origin' }).then(
    async (response) => {
      if (!response.ok)
        throw new ApiError('No se pudo consultar la configuracion de la web', response.status);
      return (await response.json()).mode;
    },
  ));
}
const identityPath = (path) => /^(auth\/|me\/profile|admin\/erp\/usuarios(?:\/|$))/.test(path);
export async function api(path, body, method = body === undefined ? 'GET' : 'POST', headers = {}) {
  const request = async () => {
    const mode = identityPath(path) ? 'legacy' : await integrationMode();
    const response = await fetch((mode === 'azure' ? '/api/v2/web/' : '/api/v1/') + path, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status === 204) return null;
    let data;
    try {
      data = await response.json();
    } catch {
      throw new ApiError(
        'El servidor no respondió correctamente. Intenta de nuevo.',
        response.status,
      );
    }
    if (!response.ok)
      throw new ApiError(
        Array.isArray(data.detail)
          ? data.detail.join(', ')
          : data.detail || data.message || 'No se pudo completar la solicitud',
        response.status,
      );
    return data;
  };
  // Solo agrupa GET simultáneos, nunca guarda datos privados en caché persistente.
  if (method !== 'GET') return request();
  const key = path + JSON.stringify(headers);
  if (!pending.has(key))
    pending.set(
      key,
      request().finally(() => pending.delete(key)),
    );
  return pending.get(key);
}
