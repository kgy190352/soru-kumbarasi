import { API_URL } from '../constants/config';

/* Hatalari AYIRT EDILEBILIR hale getirir:
     - "Sunucuya ulasilamadi"  -> ag/adres/CORS sorunu
     - "HTTP 422 ..."          -> istek sunucuya ULASTI ama govde hatali
   Bu ayrim olmadan iki cok farkli sorun ayni mesaji veriyordu. */
export async function apiFetch(path, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { ...options, signal: controller.signal });
  } catch (e) {
    clearTimeout(timer);
    const err = new Error(
      e.name === 'AbortError'
        ? `Zaman aşımı (${timeoutMs / 1000} sn) — sunucu yanıt vermedi`
        : 'Sunucuya ulaşılamadı (ağ / adres / CORS)'
    );
    err.kind = 'network';
    throw err;
  }
  clearTimeout(timer);

  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 200);
    } catch (e) { /* govde okunamadi */ }
    const err = new Error(`HTTP ${res.status}${detail ? ` — ${detail}` : ''}`);
    err.kind = 'http';
    err.status = res.status;
    throw err;
  }
  return res.json();
}