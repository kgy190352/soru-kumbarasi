import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { COLORS } from '../constants/colors';
import {
  TIER_CONFIG,
  TIER_ORDER,
  YKS_2027_CONFIRMED,
  YKS_2027_DATE,
} from '../constants/config';
import { computeWeaknesses } from '../services/analyticsService';
import { streakMessage } from '../services/spacedRepetition';
import { useProfileStore } from '../store/useProfileStore';
import { useQuestionStore } from '../store/useQuestionStore';
import { daysSince, daysUntil, fmtDate, todayStr } from '../utils/dateUtils';

const TIER_SORT = { kritik: 0, onemli: 1, normal: 2 };

function TierBadge({ tier }) {
  const cfg = TIER_CONFIG[tier];
  return (
    <View style={[styles.badge, { backgroundColor: COLORS[cfg.dimKey] }]}>
      <MaterialCommunityIcons name={cfg.icon} size={12} color={COLORS[cfg.colorKey]} />
      <Text style={[styles.badgeText, { color: COLORS[cfg.colorKey] }]}>{cfg.label}</Text>
    </View>
  );
}

function WarningCard({ color, title, sub }) {
  return (
    <View style={[styles.card, { borderColor: color }]}>
      <View style={styles.rowGap}>
        <MaterialCommunityIcons name="alert" size={14} color={color} />
        <Text style={[styles.warnTitle, { color }]}>{title}</Text>
      </View>
      <Text style={styles.warnSub}>{sub}</Text>
    </View>
  );
}

export default function HomeScreen() {
  const questions = useQuestionStore((s) => s.questions);
  const examResults = useQuestionStore((s) => s.examResults);
  const streakData = useQuestionStore((s) => s.streakData);
  const loaded = useQuestionStore((s) => s.loaded);
  const justReviewed = useQuestionStore((s) => s.justReviewed);
  const init = useQuestionStore((s) => s.init);
  const reviewQuestion = useQuestionStore((s) => s.reviewQuestion);
  const deleteQuestion = useQuestionStore((s) => s.deleteQuestion);
  const clearJustReviewed = useQuestionStore((s) => s.clearJustReviewed);

  const mode = useProfileStore((s) => s.mode);
  const examName = useProfileStore((s) => s.examName);
  const examDate = useProfileStore((s) => s.examDate);

  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (!justReviewed) return undefined;
    const t = setTimeout(clearJustReviewed, 5000);
    return () => clearTimeout(t);
  }, [justReviewed, clearJustReviewed]);

  const today = todayStr();
  const active = useMemo(() => questions.filter((q) => !q.mastered), [questions]);
  const due = useMemo(
    () =>
      active
        .filter((q) => q.nextReview <= today)
        .slice()
        .sort((a, b) => TIER_SORT[a.tier] - TIER_SORT[b.tier]),
    [active, today]
  );
  const counts = useMemo(() => {
    const c = { kritik: 0, onemli: 0, normal: 0 };
    active.forEach((q) => {
      c[q.tier] += 1;
    });
    return c;
  }, [active]);
  const weaknesses = useMemo(
    () => computeWeaknesses(questions, examResults),
    [questions, examResults]
  );

  const lastAddDate = questions.length
    ? questions.map((q) => q.createdAt).sort().slice(-1)[0]
    : null;
  const daysSinceAdd = daysSince(lastAddDate);
  const daysSinceReview = daysSince(streakData ? streakData.lastDate : null);
  /* YKS modunda sabit YKS tarihi; diger sinavlarda kullanicinin girdigi
     tarih. Tarih girilmediyse geri sayim karti hic gosterilmez. */
  const isYksMode = mode === 'YKS';
  const targetDate = isYksMode ? YKS_2027_DATE : examDate ? `${examDate}T09:00:00` : null;
  const countdownDays = targetDate ? daysUntil(targetDate) : null;
  const selected = selectedId ? questions.find((q) => q.id === selectedId) : null;

  if (!loaded) {
    return <View style={styles.screen} />;
  }

  if (selected) {
    const cfg = TIER_CONFIG[selected.tier];
    const confirmDelete = () => {
      Alert.alert('Soruyu kaldır', 'Bu soru kumbaradan kalıcı olarak silinecek.', [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: () => {
            deleteQuestion(selected.id);
            setSelectedId(null);
          },
        },
      ]);
    };
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Pressable style={styles.backBtn} onPress={() => setSelectedId(null)}>
          <MaterialCommunityIcons name="arrow-left" size={16} color={COLORS.text} />
          <Text style={styles.backText}>Geri</Text>
        </Pressable>

        <View style={styles.card}>
          {selected.photo ? (
            <Image source={{ uri: selected.photo }} style={styles.photoFull} resizeMode="cover" />
          ) : null}
          <Text style={styles.dimSmall}>
            {selected.examType} · {selected.subject}
          </Text>
          <Text style={styles.reviewTopic}>{selected.topic}</Text>
          <View style={styles.badgeRow}>
            <TierBadge tier={selected.tier} />
          </View>
          {selected.note ? <Text style={styles.note}>{selected.note}</Text> : null}
          <Text style={styles.metaLine}>
            Tekrar sayısı: {selected.reviewCount || 0} · Kolaylık katsayısı:{' '}
            {(selected.efactor || 2.5).toFixed(2)} · Sıradaki aralık:{' '}
            {selected.interval || cfg.days} gün · Sıradaki tekrar: {fmtDate(selected.nextReview)}
          </Text>
        </View>

        <View style={styles.reviewBtnRow}>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: COLORS.red }]}
            onPress={() => {
              reviewQuestion(selected.id, 2);
              setSelectedId(null);
            }}
          >
            <Text style={styles.actionBtnText}>Hâlâ zorlanıyorum</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: COLORS.mint }]}
            onPress={() => {
              reviewQuestion(selected.id, 4);
              setSelectedId(null);
            }}
          >
            <Text style={styles.actionBtnText}>Çözebildim</Text>
          </Pressable>
        </View>

        <Pressable style={styles.deleteBtn} onPress={confirmDelete}>
          <MaterialCommunityIcons name="trash-can-outline" size={15} color={COLORS.red} />
          <Text style={styles.deleteText}>Bu soruyu kaldır</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const streakMsg = justReviewed ? streakMessage(streakData.current) : '';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {countdownDays !== null ? (
        <View style={styles.cdCard}>
          <View style={styles.flex1}>
            <Text style={styles.cdNum}>{countdownDays}</Text>
            <Text style={styles.cdLabel}>
              {isYksMode
                ? `YKS 2027 TYT'ye gün${YKS_2027_CONFIRMED ? '' : '\n(tahmini tarih)'}`
                : `${examName} sınavına gün`}
            </Text>
          </View>
          <MaterialCommunityIcons name="timer-sand" size={26} color={COLORS.textDim} />
        </View>
      ) : null}

      {streakData.current > 0 ? (
        <View style={styles.streakRow}>
          <MaterialCommunityIcons name="fire" size={14} color={COLORS.gold} />
          <Text style={styles.streakText}>
            {streakData.current} günlük tekrar serisi
            {streakData.longest > streakData.current
              ? ` · rekorun: ${streakData.longest}`
              : ''}
          </Text>
        </View>
      ) : null}

      {streakMsg ? (
        <View style={styles.msgCard}>
          <Text style={styles.msgText}>{streakMsg}</Text>
        </View>
      ) : null}

      {questions.length > 0 && daysSinceAdd !== null && daysSinceAdd >= 3 ? (
        <WarningCard
          color={COLORS.bronze}
          title={`${daysSinceAdd} gündür kumbarana yeni soru atmadın`}
          sub="Çözdüğün denemelerde ya da testlerde zorlandığın bir soru olmalı — unutmadan ekle."
        />
      ) : null}

      {active.length > 0 && daysSinceReview !== null && daysSinceReview >= 3 ? (
        <WarningCard
          color={COLORS.red}
          title={`${daysSinceReview} gündür kumbaradaki hiçbir soru tekrar edilmedi`}
          sub="Ne kadar geciktirirsen o kadar unutma riski artıyor. Şimdi birkaç dakika ayır."
        />
      ) : null}

      <View style={[styles.card, styles.statsCard]}>
        <Text style={styles.dimSmall}>Kumbarada biriken sorular</Text>
        <View style={styles.tierCircleRow}>
          {TIER_ORDER.map((t) => {
            const cfg = TIER_CONFIG[t];
            return (
              <View key={t} style={styles.tierCol}>
                <View style={[styles.tierCircle, { backgroundColor: COLORS[cfg.colorKey] }]}>
                  <Text style={styles.tierCircleNum}>{counts[t]}</Text>
                </View>
                <Text style={styles.tierCircleLabel}>{cfg.label.replace(' Tekrar', '')}</Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.dueLine}>
          Bugün tekrar edilecek: <Text style={styles.dueLineStrong}>{due.length}</Text> soru
        </Text>
      </View>

      {weaknesses.length > 0 ? (
        <View style={styles.card}>
          <View style={styles.rowGap}>
            <MaterialCommunityIcons name="target" size={14} color={COLORS.text} />
            <Text style={styles.weakTitle}>En çok zorlandığın dersler</Text>
          </View>
          {weaknesses.map((w, idx) => (
            <View
              key={w.key}
              style={[styles.weakRow, idx < weaknesses.length - 1 && styles.weakRowBorder]}
            >
              <Text style={styles.weakLeft}>
                {idx + 1}. {w.key}
              </Text>
              <Text style={styles.weakRight}>
                {w.activeCount} aktif soru
                {w.hardSum > 0 ? ` · ${w.hardSum} kez zorlandın` : ''}
                {w.avgNet ? ` · ort. net ${w.avgNet}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {questions.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="piggy-bank" size={32} color={COLORS.textDim} />
          <Text style={styles.emptyText}>
            Henüz kumbarana soru atmadın.{'\n'}"Ekle" sekmesinden başla.
          </Text>
        </View>
      ) : due.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="check" size={28} color={COLORS.textDim} />
          <Text style={styles.emptyText}>
            Bugün için tekrar bekleyen soru yok.{'\n'}Yarın tekrar bak.
          </Text>
        </View>
      ) : (
        due.map((q) => (
          <Pressable key={q.id} style={styles.card} onPress={() => setSelectedId(q.id)}>
            <View style={styles.qRow}>
              {q.photo ? (
                <Image source={{ uri: q.photo }} style={styles.qThumb} />
              ) : (
                <View style={styles.qThumbPh}>
                  <MaterialCommunityIcons name="image-outline" size={20} color={COLORS.textDim} />
                </View>
              )}
              <View style={styles.qInfo}>
                <Text style={styles.dimSmall}>
                  {q.examType} · {q.subject}
                </Text>
                <Text style={styles.qTopic}>{q.topic}</Text>
                <View style={styles.badgeRow}>
                  <TierBadge tier={q.tier} />
                </View>
              </View>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  flex1: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dimSmall: { fontSize: 12, color: COLORS.textDim },
  cdCard: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cdNum: { fontSize: 30, fontWeight: '600', color: COLORS.gold, lineHeight: 34 },
  cdLabel: { fontSize: 11, color: COLORS.textDim, marginTop: 3 },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 12,
  },
  streakText: { fontSize: 12, color: COLORS.gold },
  msgCard: {
    backgroundColor: COLORS.goldDim,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  msgText: { fontSize: 13, fontWeight: '600', color: COLORS.gold, textAlign: 'center' },
  warnTitle: { fontSize: 12, fontWeight: '600', flex: 1 },
  warnSub: { fontSize: 11, color: COLORS.textDim, marginTop: 4 },
  statsCard: { alignItems: 'center', paddingVertical: 20 },
  tierCircleRow: { flexDirection: 'row', gap: 22, marginTop: 10, marginBottom: 6 },
  tierCol: { alignItems: 'center' },
  tierCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tierCircleNum: { fontWeight: '600', color: '#1a1408', fontSize: 14 },
  tierCircleLabel: { fontSize: 10, color: COLORS.textDim },
  dueLine: { fontSize: 12, color: COLORS.textDim, marginTop: 10 },
  dueLineStrong: { color: COLORS.text, fontWeight: '700' },
  weakTitle: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  weakRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  weakRowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  weakLeft: { fontSize: 12, color: COLORS.text, flexShrink: 1 },
  weakRight: { fontSize: 10, color: COLORS.textDim, textAlign: 'right', flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyText: { fontSize: 13, color: COLORS.textDim, textAlign: 'center', lineHeight: 19 },
  qRow: { flexDirection: 'row', gap: 10 },
  qThumb: { width: 56, height: 56, borderRadius: 8 },
  qThumbPh: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qInfo: { flex: 1, minWidth: 0 },
  qTopic: { fontSize: 13, fontWeight: '500', color: COLORS.text, marginVertical: 3 },
  badgeRow: { flexDirection: 'row', marginTop: 4 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginBottom: 12,
  },
  backText: { fontSize: 13, color: COLORS.text, fontWeight: '500' },
  photoFull: { width: '100%', height: 220, borderRadius: 8, marginBottom: 12 },
  reviewTopic: { fontSize: 17, fontWeight: '600', color: COLORS.text, marginVertical: 4 },
  note: {
    fontSize: 13,
    color: COLORS.text,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  metaLine: { fontSize: 11, color: COLORS.textDim, marginTop: 10, lineHeight: 16 },
  reviewBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionBtn: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 12,
    alignItems: 'center',
  },
  actionBtnText: { fontSize: 13, fontWeight: '700', color: '#1a1408' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    padding: 10,
  },
  deleteText: { fontSize: 13, color: COLORS.red, fontWeight: '500' },
});