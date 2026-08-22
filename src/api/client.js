import { API_URL, FALLBACK_API_URL, IS_LOCAL_API } from '../constants/config';

/* Gelistirmede API adresi Metro'nun IP'sinden turetilir (yerel Mac).
   O sunucu kapaliysa istek olurdu; artik bir kez BULUT adresine
   yeniden deneniyor ve calisan adres hatirlaniyor. Boylece:
     - Yerel backend aciksa  -> hizli, yereli kullanir
     - Kapaliysa             -> sessizce buluta doner
   Yayinlanan surumde zaten dogrudan bulut adresi kullanilir. */
let activeBase = API_URL;

export function getActiveApiBase() {
  return activeBase;
}

async function rawFetch(base, path, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${base}${path}`, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch(path, options = {}, timeoutMs = 20000) {
  const bases = [activeBase];
  if (IS_LOCAL_API && activeBase !== FALLBACK_API_URL) bases.push(FALLBACK_API_URL);

  let lastNetworkError = null;

  for (const base of bases) {
    let res;
    try {
      res = await rawFetch(base, path, options, timeoutMs);
    } catch (e) {
      lastNetworkError =
        e.name === 'AbortError'
          ? new Error(`Zaman aşımı (${timeoutMs / 1000} sn) — ${base}`)
          : new Error(`Sunucuya ulaşılamadı — ${base}`);
      continue; // sonraki adresi dene
    }

    activeBase = base; // calisan adresi hatirla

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

  const err = lastNetworkError || new Error('Sunucuya ulaşılamadı');
  err.kind = 'network';
  throw err;
}