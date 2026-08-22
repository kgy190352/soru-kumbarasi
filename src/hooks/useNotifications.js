import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import {
  NOTIFICATIONS_SUPPORTED,
  ensureNotificationSetup,
  registerForPushToken,
  scheduleDailyReminders,
} from '../services/notificationService';
import { useQuestionStore } from '../store/useQuestionStore';

/* SM-2 verisine gore 7 gunluk yerel hatirlatma plani kurar ve soru
   listesi degistikce plani tazeler. Expo Go'da sessizce devre disidir
   (bkz. notificationService.js aciklamasi). */
export function useNotifications() {
  const questions = useQuestionStore((s) => s.questions);
  const loaded = useQuestionStore((s) => s.loaded);
  const init = useQuestionStore((s) => s.init);
  const granted = useRef(false);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED || !loaded) return undefined;
    let cancelled = false;
    (async () => {
      const ok = await ensureNotificationSetup();
      if (!ok || cancelled) return;
      granted.current = true;
      await scheduleDailyReminders(questions);
      const token = await registerForPushToken();
      if (token) {
        // TODO (backend fazi): token'i Python/FCM sunucusuna POST et.
        console.log('Expo push token:', token);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded, questions]);

  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' && granted.current) {
        scheduleDailyReminders(useQuestionStore.getState().questions);
      }
    });
    return () => sub.remove();
  }, []);
}