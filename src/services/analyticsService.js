const TIER_WEIGHTS = { kritik: 3, onemli: 2, normal: 1 };

export function computeWeaknesses(questions, examResults) {
  const bySubject = {};
  questions.forEach((q) => {
    if (q.mastered) return;
    const key = `${q.examType} · ${q.subject}`;
    if (!bySubject[key]) bySubject[key] = { activeCount: 0, hardSum: 0, score: 0 };
    bySubject[key].activeCount += 1;
    bySubject[key].hardSum += q.hardCount || 0;
    bySubject[key].score += (TIER_WEIGHTS[q.tier] || 1) + (q.hardCount || 0) * 2;
  });

  const denemeBySubject = {};
  (examResults || []).forEach((er) => {
    const key = `${er.examType} · ${er.subject}`;
    if (!denemeBySubject[key]) denemeBySubject[key] = [];
    denemeBySubject[key].push(er.net);
  });

  return Object.keys(bySubject)
    .map((key) => {
      const s = bySubject[key];
      let avgNet = null;
      if (denemeBySubject[key] && denemeBySubject[key].length) {
        avgNet = (
          denemeBySubject[key].reduce((a, b) => a + b, 0) / denemeBySubject[key].length
        ).toFixed(1);
      }
      return { key, score: s.score, activeCount: s.activeCount, hardSum: s.hardSum, avgNet };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}