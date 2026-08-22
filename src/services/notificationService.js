import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { addDays, todayStr } from '../utils/dateUtils';

/* ---------------------------------------------------------------
   NEDEN TEMBEL (LAZY) YUKLEME?
   expo-notifications, SDK 53'ten beri Expo Go'da uzak bildirimleri
   desteklemiyor ve MODUL YUKLENIR YUKLENMEZ kirmizi bir konsol
   hatasi basiyor. Bu yuzden modulu ust seviyede import etmiyoruz;
   sadece gercekten desteklenen ortamda require ediyoruz.

   - Expo Go        -> bildirimler sessizce devre disi (hata yok)
   - Development /
     production build-> tam calisir (kilit ekrani bildirimleri dahil)

   Bildirimleri telefonda test etmek istediginde:
       npx expo run:android
   ile bir development build al; bu dosyada degisiklik gerekmez.
   --------------------------------------------------------------- */

const IS_EXPO_GO = Constants.executionEnvironment === 'storeClient';
export const NOTIFICATIONS_SUPPORTED = !IS_EXPO_GO && Platform.OS !== 'web';

const CHANNEL_ID = 'daily-reminder';
const REMINDER_HOUR = 9; // her sabah 09:00
const DAYS_AHEAD = 7; // onumuzdeki 7 gun icin plan kur

let _Notifications = null;
let _handlerSet = false;

function N() {
  if (!NOTIFICATIONS_SUPPORTED) return null;
  if (!_Notifications) {
    // eslint-disable-next-line global-require
    _Notifications = require('expo-notifications');
  }
  if (!_handlerSet) {
    _Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: true,
      }),
    });
    _handlerSet = true;
  }
  return _Notifications;
}

/* Izinleri iste + Android bildirim kanalini kur. */
export async function ensureNotificationSetup() {
  const Notifications = N();
  if (!Notifications) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Günlük tekrar hatırlatması',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#e3b23c',
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

/* Expo Push Token: Python/FCM backend hazir olunca sunucuya gonderilecek. */
export async function registerForPushToken() {
  const Notifications = N();
  if (!Notifications) return null;
  try {
    if (!Device.isDevice) return null;
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    if (!projectId) return null;
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch (e) {
    return null;
  }
}

/* O gune dusen sorulardan kisisellestirilmis bildirim metni uret. */
function reminderBodyFor(questions, dateStr) {
  const due = questions.filter((q) => !q.mastered && q.nextReview <= dateStr);
  if (!due.length) return null;
  const overdue = due.filter((q) => q.nextReview < dateStr).length;
  const topicCounts = {};
  due.forEach((q) => {
    topicCounts[q.topic] = (topicCounts[q.topic] || 0) + 1;
  });
  const topTopic = Object.keys(topicCounts).sort((a, b) => topicCounts[b] - topicCounts[a])[0];
  const topCount = topicCounts[topTopic];
  if (overdue > 0) {
    return topCount > 1
      ? `Geciken ${overdue} soru var — ${topCount} ${topTopic} sorusu seni bekliyor, toplam ${due.length} tekrar.`
      : `Geciken ${overdue} soru var — toplam ${due.length} soru tekrar bekliyor. Unutma riski artıyor.`;
  }
  return topCount > 1
    ? `Bugün ${due.length} soru tekrar günü: ${topCount} tanesi ${topTopic}.`
    : `Bugün ${due.length} soru tekrar bekliyor. ${topTopic} ile başla.`;
}

/* Onumuzdeki 7 gunun sabah hatirlatmalarini kur. */
export async function scheduleDailyReminders(questions) {
  const Notifications = N();
  if (!Notifications) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = new Date();
  for (let i = 0; i < DAYS_AHEAD; i += 1) {
    const dateStr = addDays(todayStr(), i);
    const fireAt = new Date(`${dateStr}T0${REMINDER_HOUR}:00:00`);
    if (fireAt <= now) continue;
    const body = reminderBodyFor(questions, dateStr);
    if (!body) continue;
    const trigger = {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireAt,
    };
    if (Platform.OS === 'android') trigger.channelId = CHANNEL_ID;
    // eslint-disable-next-line no-await-in-loop
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Soru Kumbarası', body, sound: false },
      trigger,
    });
  }
}