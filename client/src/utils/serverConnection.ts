const SERVER_API_ORIGIN_KEY = 'vet_server_api_origin';

function isPrivateLanHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  const octets = hostname.split('.').map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }
  return octets[0] === 10
    || (octets[0] === 192 && octets[1] === 168)
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31);
}

export function normalizeLanServerOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('El enlace de conexión no tiene un formato válido.');
  }
  if (!['http:', 'https:'].includes(url.protocol)
    || !isPrivateLanHost(url.hostname)
    || url.username
    || url.password
    || (url.pathname !== '/' && url.pathname !== '')
    || url.search
    || url.hash) {
    throw new Error('Conecta AppVet solo a una dirección HTTP(S) privada de la red local.');
  }
  return url.origin;
}

export function parsePairingLink(value: string): { apiOrigin: string; pairingToken: string } {
  let link: URL;
  try {
    link = new URL(value.trim());
  } catch {
    throw new Error('Escanea o pega el enlace QR generado desde la aplicación de PC.');
  }

  const pairingToken = link.searchParams.get('pairing_token') || '';
  if (!/^(?:[a-f\d]{48}|[a-f\d]{64})$/i.test(pairingToken)) {
    throw new Error('El QR no contiene un token de vinculación válido.');
  }

  const apiUrl = link.searchParams.get('api_url') || `${link.protocol}//${link.hostname}:4000`;
  const apiOrigin = normalizeLanServerOrigin(apiUrl);
  if (new URL(apiOrigin).hostname !== link.hostname) {
    throw new Error('El servidor de API no coincide con el equipo indicado por el QR.');
  }
  return { apiOrigin, pairingToken };
}

export function getServerApiOrigin(): string | null {
  const savedOrigin = localStorage.getItem(SERVER_API_ORIGIN_KEY);
  if (!savedOrigin) return null;
  try {
    return normalizeLanServerOrigin(savedOrigin);
  } catch (error) {
    localStorage.removeItem(SERVER_API_ORIGIN_KEY);
    console.warn('Se eliminó una dirección LAN guardada que ya no es válida.', error);
    return null;
  }
}

export function setServerApiOrigin(value: string): string {
  const origin = normalizeLanServerOrigin(value);
  localStorage.setItem(SERVER_API_ORIGIN_KEY, origin);
  return origin;
}

export function clearServerApiOrigin(): void {
  localStorage.removeItem(SERVER_API_ORIGIN_KEY);
}
