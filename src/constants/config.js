import Constants from 'expo-constants';

export const YKS_2027_DATE = '2027-06-19T10:15:00';
export const YKS_2027_CONFIRMED = false;
export const MASTERY_INTERVAL_DAYS = 45;

/* ---------------------------------------------------------------
   AI + SOSYAL BACKEND ADRESI

   Gelistirme sirasinda elle IP yazmaya gerek yok: Expo, Metro
   sunucusunun adresini Constants.expoConfig.hostUri icinde verir
   (or. "10.45.88.111:8081"). Oradaki IP'yi alip 8000 portuna
   yonlendiriyoruz - yani backend'i hangi Mac'te calistiriyorsan
   telefon otomatik onu bulur.

   Prodüksiyonda (yayinlanan uygulamada) hostUri olmaz; o zaman
   PROD_API_URL kullanilir. Yayina cikmadan burayi kendi sunucu
   adresinle degistir.
   --------------------------------------------------------------- */
/* YAYINA CIKMADAN ONCE: burayi bulut sunucunun adresiyle degistir.
   Ornek: 'https://soru-kumbarasi-api.fly.dev'
   Gelistirme sirasinda bu deger KULLANILMAZ; asagidaki resolveApiUrl
   Metro'nun adresinden yereldeki Mac'i otomatik bulur. */
const PROD_API_URL = 'https://soru-kumbarasi-api.fly.dev'; // CANLI
const API_PORT = 8000;

function resolveApiUrl() {
  const hostUri =
    Constants?.expoConfig?.hostUri ||
    Constants?.manifest2?.extra?.expoGo?.developer?.hostUri ||
    '';
  const host = hostUri.split(':')[0];
  if (host) return `http://${host}:${API_PORT}`;
  return PROD_API_URL;
}

export const API_URL = resolveApiUrl();

/* Gelistirme sirasinda yereldeki sunucu kapaliysa buluta dusmek icin.
   client.js bunu otomatik kullanir; sen bir sey yapmazsin. */
export const FALLBACK_API_URL = PROD_API_URL;
export const IS_LOCAL_API = API_URL !== PROD_API_URL;

export const TIER_CONFIG = {
  kritik: { label: 'Kritik Tekrar', days: 5, colorKey: 'gold', dimKey: 'goldDim', icon: 'fire' },
  onemli: { label: 'Önemli Tekrar', days: 10, colorKey: 'silver', dimKey: 'silverDim', icon: 'lightning-bolt' },
  normal: { label: 'Normal Tekrar', days: 15, colorKey: 'bronze', dimKey: 'bronzeDim', icon: 'clock-outline' },
};

export const TIER_ORDER = ['kritik', 'onemli', 'normal'];