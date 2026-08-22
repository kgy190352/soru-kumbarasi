import { create } from 'zustand';
import { getJSON, KEYS, setJSON } from '../services/storage';

/* Uygulama iki modda calisir:

   YKS   - tam deneyim: yapay zeka ile konu tahmini, mufredat dagilimi
           (2018-2025 soru istatistikleri), deneme takibi ve siralama
           tahmini. Bunlarin hepsi YKS'ye ozgu verilere dayanir.

   GENEL - KPSS, TUS, DGS, YDS, ALES, LGS gibi diger sinavlar icin.
           Bu sinavlara ait mufredat/katsayi verimiz olmadigi icin
           o ozellikler kapatilir. Geriye uygulamanin sinavdan
           BAGIMSIZ calisan cekirdegi kalir: soru biriktirme, SM-2
           arali tekrar, hata etiketleri, zayiflik analizi, kutuphane
           ve sosyal ozellikler. Ders/konu elle girilir.

   Mod istenildigi zaman degistirilebilir; hicbir veri silinmez. */

export const EXAM_PRESETS = [
  { id: 'YKS',  label: 'YKS',  sub: 'TYT / AYT — üniversite sınavı', mode: 'YKS' },
  { id: 'KPSS', label: 'KPSS', sub: 'Kamu personeli seçme sınavı',   mode: 'GENEL' },
  { id: 'TUS',  label: 'TUS',  sub: 'Tıpta uzmanlık sınavı',          mode: 'GENEL' },
  { id: 'DGS',  label: 'DGS',  sub: 'Dikey geçiş sınavı',             mode: 'GENEL' },
  { id: 'ALES', label: 'ALES', sub: 'Akademik personel sınavı',       mode: 'GENEL' },
  { id: 'YDS',  label: 'Dil sınavı', sub: 'YDS / YÖKDİL / TOEFL',     mode: 'GENEL' },
  { id: 'LGS',  label: 'LGS',  sub: 'Liseye geçiş sınavı',            mode: 'GENEL' },
  { id: 'DIGER',label: 'Diğer', sub: 'Kendi sınavını / dersini yaz',  mode: 'GENEL' },
];

const DEFAULTS = {
  mode: 'YKS',
  examId: 'YKS',
  examName: 'YKS',
  examDate: null,     // 'YYYY-MM-DD' — GENEL modda geri sayim icin
  onboarded: false,
};

export const useProfileStore = create((set, get) => ({
  ...DEFAULTS,
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    const saved = await getJSON(KEYS.PROFILE, {});
    set({ ...DEFAULTS, ...saved, loaded: true });
  },

  persist: async () => {
    const s = get();
    await setJSON(KEYS.PROFILE, {
      mode: s.mode,
      examId: s.examId,
      examName: s.examName,
      examDate: s.examDate,
      onboarded: s.onboarded,
    });
  },

  setExam: async ({ examId, examName, examDate }) => {
    const preset = EXAM_PRESETS.find((p) => p.id === examId);
    set({
      examId,
      mode: preset ? preset.mode : 'GENEL',
      examName: (examName || (preset ? preset.label : 'Sınav')).slice(0, 30),
      examDate: examDate || null,
    });
    await get().persist();
  },

  completeOnboarding: async () => {
    set({ onboarded: true });
    await get().persist();
  },

  resetOnboarding: async () => {
    set({ onboarded: false });
    await get().persist();
  },
}));

export const isYks = (mode) => mode === 'YKS';