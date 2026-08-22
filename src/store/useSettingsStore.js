import { create } from 'zustand';
import { getJSON, KEYS, setJSON } from '../services/storage';

/* Kullanicinin ekledigi ozel konular ve yil dizileri.
   examData yardimcilarina (getTopics, topicStats...) parametre olarak verilir. */
export const useSettingsStore = create((set, get) => ({
  customTopics: {},
  customYears: {},
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    const [customTopics, customYears] = await Promise.all([
      getJSON(KEYS.CUSTOM_TOPICS, {}),
      getJSON(`${KEYS.CUSTOM_TOPICS}:years`, {}),
    ]);
    set({ customTopics, customYears, loaded: true });
  },

  addCustomTopic: async (examType, subject, name, values, years) => {
    const customTopics = JSON.parse(JSON.stringify(get().customTopics));
    if (!customTopics[examType]) customTopics[examType] = {};
    if (!customTopics[examType][subject]) customTopics[examType][subject] = {};
    customTopics[examType][subject][name] = values;
    const updates = { customTopics };
    if (years) {
      const customYears = JSON.parse(JSON.stringify(get().customYears));
      if (!customYears[examType]) customYears[examType] = {};
      customYears[examType][subject] = years;
      updates.customYears = customYears;
      await setJSON(`${KEYS.CUSTOM_TOPICS}:years`, customYears);
    }
    set(updates);
    await setJSON(KEYS.CUSTOM_TOPICS, customTopics);
  },

  deleteCustomTopic: async (examType, subject, name) => {
    const customTopics = JSON.parse(JSON.stringify(get().customTopics));
    if (customTopics[examType] && customTopics[examType][subject]) {
      delete customTopics[examType][subject][name];
    }
    set({ customTopics });
    await setJSON(KEYS.CUSTOM_TOPICS, customTopics);
  },
}));