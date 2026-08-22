import {
  ANCHOR_POINTS,
  BASE_2019_REF,
  CURVE_2019,
  CURVE_2020,
  CURVE_BY_YEAR,
  SUBJECT_TOTALS,
  YEAR_SHIFT,
  YEARLY_COEF,
} from '../constants/rankingData';

/* Net hesabi: 4 yanlis 1 dogruyu goturur. */
export function computeNet(correct, wrong) {
  const c = parseFloat(correct) || 0;
  const w = parseFloat(wrong) || 0;
  return Math.max(0, c - w / 4);
}

/* Bos = resmi toplam soru - dogru - yanlis (toplam biliniyorsa). */
export function autoBlank(examType, subject, correct, wrong) {
  const total = SUBJECT_TOTALS[examType] && SUBJECT_TOTALS[examType][subject];
  if (!total) return null;
  const c = parseFloat(correct) || 0;
  const w = parseFloat(wrong) || 0;
  const blank = total - c - w;
  return blank >= 0 ? blank : 0;
}

/* OBP: diploma notu x 5 (250-500 arasi), yerlestirmeye katkisi x0.12. */
export function computeOBP(ortalama) {
  let o =
    ortalama === '' || ortalama === null || typeof ortalama === 'undefined'
      ? 80
      : parseFloat(ortalama);
  if (Number.isNaN(o)) o = 80;
  const obp = Math.min(500, Math.max(250, o * 5));
  return { obp, katki: obp * 0.12 };
}

/* O yilin GERCEK ÖSYM katsayilariyla yerlestirme puani. */
export function computeYearlyPuan(puanTuru, yearIdx, dybMap, obpKatki) {
  const table = YEARLY_COEF[puanTuru];
  let puan = table.base[yearIdx];
  Object.keys(table.subjects).forEach((subj) => {
    const dyb = dybMap[subj] || { correct: '', wrong: '' };
    const net = computeNet(dyb.correct, dyb.wrong);
    puan += net * table.subjects[subj][yearIdx];
  });
  puan += obpKatki;
  return Math.max(100, puan);
}

/* Kumulatif dagilim egrisi uzerinde log-olcekli enterpolasyon.
   Siralama dagilimi ust dilimde ustel buyudugu icin dogrusal degil,
   log uzayinda enterpole edilir. */
function logInterpCurve(curve, puan) {
  if (puan >= curve[0][0]) return curve[0][1];
  if (puan <= curve[curve.length - 1][0]) return curve[curve.length - 1][1];
  for (let i = 0; i < curve.length - 1; i += 1) {
    const hi = curve[i];
    const lo = curve[i + 1];
    if (puan <= hi[0] && puan >= lo[0]) {
      const t = (hi[0] - puan) / (hi[0] - lo[0]);
      const logRank = Math.log(hi[1]) + t * (Math.log(lo[1]) - Math.log(hi[1]));
      return Math.exp(logRank);
    }
  }
  return curve[curve.length - 1][1];
}

/* Bir yilin 2019 esdeger puanini verir (taban puan farki duzeltmesi). */
function toPuanEq(puanTuru, year, puan) {
  const table = YEARLY_COEF[puanTuru];
  const idx = table.years.indexOf(year);
  if (idx === -1) return puan;
  const offset = table.base[idx] - (BASE_2019_REF[puanTuru] || BASE_2019_REF.SAY);
  return puan - offset;
}

function baseRankFor(puanTuru, year, puan) {
  const curve = CURVE_2019[puanTuru] || CURVE_2019.SAY;
  return logInterpCurve(curve, toPuanEq(puanTuru, year, puan));
}

/* Siralama tahmini - 4 kademeli:
   1) 2020 + puan >= 400  -> 2020'nin gercek YOGUN egrisi (13 nokta).
   2) Yilin >= 2 gercek capa noktasi var ve puan aralik icinde
      -> dogrudan log-olcekli enterpolasyon. Bu, tek olcekli kaydirmanin
         yapamadigi seyi yapar: o yilin egri SEKLINI temsil eder
         (2024/2025'te ust bant secici, orta bant yigilmali).
   3) Yilin >= 1 capa noktasi var -> en yakin capadan yerel kaydirma
      hesaplanip 2019 egrisine uygulanir; guven, capaya olan puan
      uzakligina gore dusurulur.
   4) Hicbiri yoksa -> eski YEAR_SHIFT tablosu (kaba tahmin). */
export function estimateRanking(puanTuru, year, puan) {
  /* 1) O yila ait RESMI ÖSYM yerlestirme egrisi varsa dogrudan kullan.
        (2024, 2025 - TABLO-3/TABLO-4 verisinden insa edildi.)
        470 puan ustunde program sayisi azaldigi icin guven duser. */
  const official = CURVE_BY_YEAR[year] && CURVE_BY_YEAR[year][puanTuru];
  if (official && official.length) {
    const rank = logInterpCurve(official, puan);
    return { rank: Math.max(1, rank), confidence: puan > 470 ? 2 : 3 };
  }

  const curve2020 = CURVE_2020[puanTuru];
  if (year === 2020 && curve2020 && puan >= curve2020[curve2020.length - 1][0]) {
    return { rank: Math.max(1, logInterpCurve(curve2020, puan)), confidence: 3 };
  }

  const anchors = (ANCHOR_POINTS[puanTuru] && ANCHOR_POINTS[puanTuru][year]) || [];

  if (anchors.length >= 2) {
    const sorted = anchors.slice().sort((a, b) => b[0] - a[0]);
    const hi = sorted[0][0];
    const lo = sorted[sorted.length - 1][0];
    if (puan <= hi && puan >= lo) {
      return { rank: Math.max(1, logInterpCurve(sorted, puan)), confidence: 3 };
    }
  }

  if (anchors.length >= 1) {
    let nearest = anchors[0];
    anchors.forEach((a) => {
      if (Math.abs(a[0] - puan) < Math.abs(nearest[0] - puan)) nearest = a;
    });
    const [aPuan, aRank] = nearest;
    const aBase = baseRankFor(puanTuru, year, aPuan);
    const shift = Math.log(aRank / aBase); // capada birebir tutar
    const rank = baseRankFor(puanTuru, year, puan) * Math.exp(shift);
    const dist = Math.abs(puan - aPuan);
    const confidence = dist <= 15 ? 3 : dist <= 60 ? 2 : 1;
    return { rank: Math.max(1, rank), confidence };
  }

  const ys = (YEAR_SHIFT[puanTuru] && YEAR_SHIFT[puanTuru][year]) || [0, 1];
  const rank = baseRankFor(puanTuru, year, puan) * Math.exp(ys[0]);
  return { rank: Math.max(1, rank), confidence: Math.min(ys[1], 2) };
}

export function fmtRank(n) {
  return Math.round(n).toLocaleString('tr-TR');
}