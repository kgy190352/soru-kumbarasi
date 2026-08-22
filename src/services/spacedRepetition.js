import { MASTERY_INTERVAL_DAYS, TIER_CONFIG } from '../constants/config';
import { addDays, todayStr } from '../utils/dateUtils';

export function sm2Update(question, quality) {
  const q = { ...question };
  if (typeof q.efactor !== 'number') q.efactor = 2.5;
  if (typeof q.repetitions !== 'number') q.repetitions = 0;
  if (typeof q.interval !== 'number') q.interval = TIER_CONFIG[q.tier].days;

  let newEF = q.efactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (newEF < 1.3) newEF = 1.3;
  q.efactor = newEF;

  if (quality < 3) {
    q.repetitions = 0;
    q.interval = 1;
  } else {
    if (q.repetitions === 0) {
      q.interval = TIER_CONFIG[q.tier].days;
    } else {
      q.interval = Math.round(q.interval * q.efactor);
    }
    q.repetitions += 1;
  }

  q.reviewCount = (q.reviewCount || 0) + 1;
  q.nextReview = addDays(todayStr(), q.interval);
  if (quality >= 3 && q.interval >= MASTERY_INTERVAL_DAYS && q.repetitions >= 4) {
    q.mastered = true;
  }
  return q;
}

export function streakMessage(current) {
  if (current >= 30) return `🔥 ${current} gündür kesintisiz tekrar ediyorsun! Bu artık bir alışkanlık, tebrikler!`;
  if (current >= 14) return `🔥 ${current} gün üst üste! İki haftadır durmuyorsun, harika gidiyorsun!`;
  if (current >= 7) return `🔥 ${current} gün üst üste! Bir haftadır kesintisiz, bu disiplin sınavda işine yarayacak!`;
  if (current >= 3) return `🔥 ${current} gün üst üste tekrar ediyorsun, harika gidiyorsun!`;
  if (current >= 1) return '🔥 İlk tekrarını yaptın, güzel başlangıç!';
  return '';
}