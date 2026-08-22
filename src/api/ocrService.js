import { Platform } from 'react-native';
import { apiFetch } from './client';

/* Fotografi backend'e gonderir; OCR metni + sinir agi tahminleri doner.
   Donen sekil: { ocr_text, predictions: [{ examType, subject, topic, confidence }] }

   PLATFORM FARKI (onemli):
   React Native'de FormData'ya { uri, name, type } seklinde bir nesne
   eklenir - bu RN'e ozgu bir kolayliktir. Tarayicida ise bu nesne
   duz metne cevrilir ve sunucuya gecerli bir dosya gitmez. Bu yuzden
   web'de once uri'den gercek bir Blob uretiyoruz. */
export async function predictFromPhoto(uri) {
  const form = new FormData();

  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    form.append('file', blob, 'soru.jpg');
  } else {
    form.append('file', { uri, name: 'soru.jpg', type: 'image/jpeg' });
  }

  return apiFetch(
    '/api/v1/predict',
    { method: 'POST', body: form, headers: { Accept: 'application/json' } },
    60000
  );
}

/* Ogrencinin kaydettigi gercek etiketi egitim verisine ekler
   (fire-and-forget: basarisiz olursa sessizce gecilir). */
export function sendTrainingFeedback(payload) {
  apiFetch('/api/v1/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}