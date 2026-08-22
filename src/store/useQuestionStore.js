import { create } from 'zustand';
import { sm2Update } from '../services/spacedRepetition';
import { getJSON, KEYS, setJSON } from '../services/storage';
import { addDays, todayStr } from '../utils/dateUtils';

function bumpStreak(prev) {
  const today = todayStr();
  const sd = { current: 0, longest: 0, lastDate: null, ...(prev || {}) };
  if (sd.lastDate === today) {
    // bugün zaten sayıldı
  } else if (sd.lastDate === addDays(today, -1)) {
    sd.current = (sd.current || 0) + 1;
  } else {
    sd.current = 1;
  }
  sd.lastDate = today;
  if (sd.current > (sd.longest || 0)) sd.longest = sd.current;
  return sd;
}

export const useQuestionStore = create((set, get) => ({
  questions: [],
  examResults: [],
  streakData: { current: 0, longest: 0, lastDate: null },
  loaded: false,
  justReviewed: false,

  init: async () => {
    if (get().loaded) return;
    const [questions, examResults, streakData] = await Promise.all([
      getJSON(KEYS.QUESTIONS, []),
      getJSON(KEYS.EXAM_RESULTS, []),
      getJSON(KEYS.STREAK, { current: 0, longest: 0, lastDate: null }),
    ]);
    set({ questions, examResults, streakData, loaded: true });
  },

  addQuestion: async (question) => {
    const questions = [...get().questions, question];
    set({ questions });
    await setJSON(KEYS.QUESTIONS, questions);
  },

  updateQuestion: async (id, patch) => {
    const questions = get().questions.map((q) => (q.id === id ? { ...q, ...patch } : q));
    set({ questions });
    await setJSON(KEYS.QUESTIONS, questions);
  },

  reviewQuestion: async (id, quality) => {
    const questions = get().questions.map((q) => {
      if (q.id !== id) return q;
      const base = quality < 3 ? { ...q, hardCount: (q.hardCount || 0) + 1 } : q;
      // lastReviewedAt: sosyal ekrandaki "bugun kac tekrar" sayaci icin
      return { ...sm2Update(base, quality), lastReviewedAt: todayStr() };
    });
    const streakData = bumpStreak(get().streakData);
    set({ questions, streakData, justReviewed: true });
    await Promise.all([
      setJSON(KEYS.QUESTIONS, questions),
      setJSON(KEYS.STREAK, streakData),
    ]);
  },

  deleteQuestion: async (id) => {
    const questions = get().questions.filter((q) => q.id !== id);
    set({ questions });
    await setJSON(KEYS.QUESTIONS, questions);
  },

  clearJustReviewed: () => set({ justReviewed: false }),
}));