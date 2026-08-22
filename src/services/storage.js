import AsyncStorage from '@react-native-async-storage/async-storage';

export const KEYS = {
  QUESTIONS: 'sk:questions',
  EXAM_RESULTS: 'sk:exam-results',
  GENERAL_EXAMS: 'sk:general-exams',
  STREAK: 'sk:streak',
  CUSTOM_TOPICS: 'sk:custom-topics',
  SETTINGS: 'sk:settings',
  SOCIAL: 'sk:social',
  PROFILE: 'sk:profile',
};

export async function getJSON(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw != null ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

export async function setJSON(key, value) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

export async function removeKey(key) {
  try {
    await AsyncStorage.removeItem(key);
  } catch (e) {}
}