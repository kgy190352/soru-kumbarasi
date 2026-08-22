import { create } from 'zustand';
import { getJSON, KEYS, setJSON } from '../services/storage';
import { useQuestionStore } from './useQuestionStore';

/* Konu bazli deneme sonuclari + genel denemeler.
   examResults, Bugun ekranindaki zayiflik analizi icin
   useQuestionStore'a da senkronlanir. */
export const useExamStore = create((set, get) => ({
  examResults: [],
  generalExams: [],
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    const [examResults, generalExams] = await Promise.all([
      getJSON(KEYS.EXAM_RESULTS, []),
      getJSON(KEYS.GENERAL_EXAMS, []),
    ]);
    set({ examResults, generalExams, loaded: true });
    useQuestionStore.setState({ examResults });
  },

  addExamResult: async (er) => {
    const examResults = [...get().examResults, er];
    set({ examResults });
    useQuestionStore.setState({ examResults });
    await setJSON(KEYS.EXAM_RESULTS, examResults);
  },

  deleteExamResult: async (id) => {
    const examResults = get().examResults.filter((e) => e.id !== id);
    set({ examResults });
    useQuestionStore.setState({ examResults });
    await setJSON(KEYS.EXAM_RESULTS, examResults);
  },

  addGeneralExam: async (ge) => {
    const generalExams = [...get().generalExams, ge];
    set({ generalExams });
    await setJSON(KEYS.GENERAL_EXAMS, generalExams);
  },

  deleteGeneralExam: async (id) => {
    const generalExams = get().generalExams.filter((g) => g.id !== id);
    set({ generalExams });
    await setJSON(KEYS.GENERAL_EXAMS, generalExams);
  },
}));