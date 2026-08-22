import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS } from '../constants/colors';
import { TIER_CONFIG, TIER_ORDER } from '../constants/config';
import { tagLabel } from '../constants/errorTags';
import { useProfileStore } from '../store/useProfileStore';
import { useQuestionStore } from '../store/useQuestionStore';
import { fmtDate, todayStr } from '../utils/dateUtils';

const TIER_FILTERS = ['all', ...TIER_ORDER];

function trLower(s) {
  return (s || '').toLocaleLowerCase('tr-TR');
}

function TierBadgeSmall({ tier }) {
  const cfg = TIER_CONFIG[tier];
  return (
    <View style={[styles.badge, { backgroundColor: COLORS[cfg.dimKey] }]}>
      <Text style={[styles.badgeText, { color: COLORS[cfg.colorKey] }]}>
        {cfg.label.replace(' Tekrar', '')}
      </Text>
    </View>
  );
}

function MasteredBadge() {
  return (
    <View style={[styles.badge, { backgroundColor: COLORS.silverDim }]}>
      <MaterialCommunityIcons name="check" size={11} color={COLORS.mint} />
      <Text style={[styles.badgeText, { color: COLORS.mint }]}> Öğrenildi</Text>
    </View>
  );
}

export default function LibraryScreen() {
  const questions = useQuestionStore((s) => s.questions);
  const init = useQuestionStore((s) => s.init);
  const deleteQuestion = useQuestionStore((s) => s.deleteQuestion);
  const updateQuestion = useQuestionStore((s) => s.updateQuestion);

  const examName = useProfileStore((s) => s.examName);
  const mode = useProfileStore((s) => s.mode);
  const resetOnboarding = useProfileStore((s) => s.resetOnboarding);

  const changeExam = async () => {
    await resetOnboarding();
    router.replace('/onboarding');
  };

  const [view, setView] = useState('aktif'); // 'aktif' | 'ogrenilen'
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');
  const [showSubjects, setShowSubjects] = useState(false);
  const [detailId, setDetailId] = useState(null);

  useEffect(() => {
    init();
  }, [init]);

  const activeCount = useMemo(() => questions.filter((q) => !q.mastered).length, [questions]);
  const masteredCount = questions.length - activeCount;

  const subjects = useMemo(() => {
    const set = [];
    questions.forEach((q) => {
      const key = `${q.examType} · ${q.subject}`;
      if (!set.includes(key)) set.push(key);
    });
    return set.sort();
  }, [questions]);

  const filtered = useMemo(() => {
    const term = trLower(search.trim());
    return questions
      .filter((q) => (view === 'aktif' ? !q.mastered : q.mastered))
      .filter(
        (q) => subjectFilter === 'all' || `${q.examType} · ${q.subject}` === subjectFilter
      )
      .filter((q) => tierFilter === 'all' || q.tier === tierFilter)
      .filter(
        (q) =>
          !term ||
          trLower(q.topic).includes(term) ||
          trLower(q.subject).includes(term) ||
          trLower(q.note).includes(term)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [questions, view, subjectFilter, tierFilter, search]);

  const detail = detailId ? questions.find((q) => q.id === detailId) : null;

  const confirmDelete = (q) => {
    Alert.alert('Soruyu sil', 'Bu soru kütüphaneden kalıcı olarak silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          deleteQuestion(q.id);
          setDetailId(null);
        },
      },
    ]);
  };

  const unmaster = (q) => {
    updateQuestion(q.id, {
      mastered: false,
      repetitions: 0,
      interval: TIER_CONFIG[q.tier].days,
      nextReview: todayStr(),
    });
    setDetailId(null);
  };

  const renderItem = ({ item: q }) => (
    <Pressable style={styles.gridCard} onPress={() => setDetailId(q.id)}>
      {q.photo ? (
        <Image source={{ uri: q.photo }} style={styles.gridPhoto} resizeMode="cover" />
      ) : (
        <View style={styles.gridPhotoPh}>
          <MaterialCommunityIcons name="image-off-outline" size={22} color={COLORS.textDim} />
        </View>
      )}
      <View style={styles.gridInfo}>
        <Text style={styles.gridSubject} numberOfLines={1}>
          {q.examType} · {q.subject}
        </Text>
        <Text style={styles.gridTopic} numberOfLines={2}>
          {q.topic}
        </Text>
        <View style={styles.gridFooter}>
          {q.mastered ? <MasteredBadge /> : <TierBadgeSmall tier={q.tier} />}
          <Text style={styles.gridMeta}>{q.reviewCount || 0} tekrar</Text>
        </View>
      </View>
    </Pressable>
  );

  const header = (
    <View>
      {/* HAZIRLANILAN SINAV */}
      <Pressable style={styles.examRow} onPress={changeExam}>
        <MaterialCommunityIcons name="school-outline" size={16} color={COLORS.textDim} />
        <View style={styles.flex1}>
          <Text style={styles.examLabel}>Hazırlandığın sınav</Text>
          <Text style={styles.examName}>
            {examName}
            {mode === 'YKS' ? ' · tam sürüm' : ' · sade sürüm'}
          </Text>
        </View>
        <Text style={styles.examChange}>Değiştir</Text>
      </Pressable>

      {/* SAYAC SATIRI */}
      <View style={styles.statRow}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{questions.length}</Text>
          <Text style={styles.statLabel}>Toplam</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: COLORS.gold }]}>{activeCount}</Text>
          <Text style={styles.statLabel}>Aktif</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: COLORS.mint }]}>{masteredCount}</Text>
          <Text style={styles.statLabel}>Öğrenildi</Text>
        </View>
      </View>

      {/* AKTIF / OGRENILEN SEKMESI */}
      <View style={styles.segmentRow}>
        <Pressable
          style={[styles.segment, view === 'aktif' && styles.segmentActive]}
          onPress={() => setView('aktif')}
        >
          <Text style={[styles.segmentText, view === 'aktif' && styles.segmentTextActive]}>
            Aktif ({activeCount})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segment, view === 'ogrenilen' && styles.segmentActive]}
          onPress={() => setView('ogrenilen')}
        >
          <Text style={[styles.segmentText, view === 'ogrenilen' && styles.segmentTextActive]}>
            Öğrenilenler ({masteredCount})
          </Text>
        </Pressable>
      </View>

      {/* ARAMA */}
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={17} color={COLORS.textDim} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Konu, ders veya not ara..."
          placeholderTextColor={COLORS.textDim}
        />
        {search ? (
          <Pressable hitSlop={8} onPress={() => setSearch('')}>
            <MaterialCommunityIcons name="close-circle" size={16} color={COLORS.textDim} />
          </Pressable>
        ) : null}
      </View>

      {/* FILTRELER */}
      <View style={styles.filterRow}>
        <Pressable style={styles.subjectChip} onPress={() => setShowSubjects(true)}>
          <MaterialCommunityIcons name="filter-variant" size={13} color={COLORS.textDim} />
          <Text style={styles.subjectChipText} numberOfLines={1}>
            {subjectFilter === 'all' ? 'Tüm dersler' : subjectFilter}
          </Text>
          <MaterialCommunityIcons name="chevron-down" size={14} color={COLORS.textDim} />
        </Pressable>
        {TIER_FILTERS.map((t) => {
          const on = tierFilter === t;
          const label = t === 'all' ? 'Tümü' : TIER_CONFIG[t].label.replace(' Tekrar', '');
          const color = t === 'all' ? COLORS.text : COLORS[TIER_CONFIG[t].colorKey];
          return (
            <Pressable
              key={t}
              style={[styles.tierChip, on && { borderColor: color, backgroundColor: COLORS.surface2 }]}
              onPress={() => setTierFilter(t)}
            >
              <Text style={[styles.tierChipText, on && { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        data={filtered}
        keyExtractor={(q) => q.id}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.columnWrap}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons
              name={view === 'aktif' ? 'bookshelf' : 'trophy-outline'}
              size={32}
              color={COLORS.textDim}
            />
            <Text style={styles.emptyText}>
              {questions.length === 0
                ? 'Kütüphanen henüz boş.\n"Ekle" sekmesinden soru biriktirmeye başla.'
                : view === 'ogrenilen'
                ? 'Henüz öğrenilmiş soru yok.\nSM-2 döngüsünü tamamlayan sorular buraya taşınır.'
                : 'Bu filtrelerle eşleşen soru yok.'}
            </Text>
          </View>
        }
        keyboardShouldPersistTaps="handled"
      />

      {/* DERS FILTRESI MODALI */}
      <Modal
        visible={showSubjects}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSubjects(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowSubjects(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Derse göre filtrele</Text>
            <FlatList
              data={['all', ...subjects]}
              keyExtractor={(i) => i}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.optionRow, item === subjectFilter && styles.optionRowActive]}
                  onPress={() => {
                    setSubjectFilter(item);
                    setShowSubjects(false);
                  }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      item === subjectFilter && { color: COLORS.gold, fontWeight: '600' },
                    ]}
                  >
                    {item === 'all' ? 'Tüm dersler' : item}
                  </Text>
                  {item === subjectFilter ? (
                    <MaterialCommunityIcons name="check" size={16} color={COLORS.gold} />
                  ) : null}
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>

      {/* SORU DETAY MODALI */}
      <Modal
        visible={!!detail}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailId(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailSheet}>
            {detail ? (
              <ScrollView contentContainerStyle={styles.detailContent}>
                <View style={styles.detailHead}>
                  <Text style={styles.detailSubject}>
                    {detail.examType} · {detail.subject}
                  </Text>
                  <Pressable hitSlop={10} onPress={() => setDetailId(null)}>
                    <MaterialCommunityIcons name="close" size={20} color={COLORS.textDim} />
                  </Pressable>
                </View>
                <Text style={styles.detailTopic}>{detail.topic}</Text>
                <View style={styles.detailBadgeRow}>
                  {detail.mastered ? <MasteredBadge /> : <TierBadgeSmall tier={detail.tier} />}
                </View>

                {detail.photo ? (
                  <Image
                    source={{ uri: detail.photo }}
                    style={styles.detailPhoto}
                    resizeMode="contain"
                  />
                ) : null}

                {(detail.errorTags || []).length > 0 ? (
                  <View style={styles.detailTagWrap}>
                    {detail.errorTags.map((t) => (
                      <View key={t} style={styles.detailTag}>
                        <Text style={styles.detailTagText}>{tagLabel(t)}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {detail.note ? <Text style={styles.detailNote}>{detail.note}</Text> : null}

                <Text style={styles.detailMeta}>
                  Eklendi: {fmtDate(detail.createdAt)} · Tekrar: {detail.reviewCount || 0} ·
                  Zorlanma: {detail.hardCount || 0} · Kolaylık:{' '}
                  {(detail.efactor || 2.5).toFixed(2)}
                  {detail.mastered
                    ? ''
                    : ` · Sıradaki tekrar: ${fmtDate(detail.nextReview)} (${
                        detail.interval || TIER_CONFIG[detail.tier].days
                      } gün aralık)`}
                </Text>

                {detail.mastered ? (
                  <Pressable
                    style={[styles.detailBtn, { backgroundColor: COLORS.mint }]}
                    onPress={() => unmaster(detail)}
                  >
                    <MaterialCommunityIcons name="restart" size={16} color="#08251e" />
                    <Text style={styles.detailBtnText}>Tekrar döngüsüne geri al</Text>
                  </Pressable>
                ) : null}

                <Pressable style={styles.deleteBtn} onPress={() => confirmDelete(detail)}>
                  <MaterialCommunityIcons name="trash-can-outline" size={15} color={COLORS.red} />
                  <Text style={styles.deleteText}>Bu soruyu sil</Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 48 },
  columnWrap: { gap: 10 },

  flex1: { flex: 1 },
  examRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  examLabel: { fontSize: 10, color: COLORS.textDim },
  examName: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginTop: 1 },
  examChange: { fontSize: 12, color: COLORS.gold, fontWeight: '600' },
  statRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 10,
  },
  statNum: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  statLabel: { fontSize: 10, color: COLORS.textDim, marginTop: 2 },

  segmentRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 3,
    gap: 3,
    marginBottom: 10,
  },
  segment: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentActive: { backgroundColor: COLORS.gold },
  segmentText: { fontSize: 12, fontWeight: '600', color: COLORS.textDim },
  segmentTextActive: { color: '#221a08' },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: COLORS.text },

  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
    alignItems: 'center',
  },
  subjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: 180,
  },
  subjectChipText: { fontSize: 11, color: COLORS.text, flexShrink: 1 },
  tierChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  tierChipText: { fontSize: 11, color: COLORS.textDim, fontWeight: '500' },

  gridCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 10,
  },
  gridPhoto: { width: '100%', height: 100 },
  gridPhotoPh: {
    width: '100%',
    height: 100,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridInfo: { padding: 10 },
  gridSubject: { fontSize: 10, color: COLORS.textDim },
  gridTopic: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.text,
    marginTop: 2,
    minHeight: 32,
  },
  gridFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 4,
  },
  gridMeta: { fontSize: 9, color: COLORS.textDim },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText: { fontSize: 9, fontWeight: '600' },

  empty: { alignItems: 'center', paddingVertical: 50, gap: 10 },
  emptyText: { fontSize: 13, color: COLORS.textDim, textAlign: 'center', lineHeight: 19 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    maxHeight: '70%',
  },
  modalTitle: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 10 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 8,
    gap: 8,
  },
  optionRowActive: { backgroundColor: COLORS.surface2 },
  optionText: { fontSize: 13, color: COLORS.text, flexShrink: 1 },

  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  detailSheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    maxHeight: '88%',
  },
  detailContent: { padding: 18, paddingBottom: 36 },
  detailHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailSubject: { fontSize: 12, color: COLORS.textDim },
  detailTopic: { fontSize: 17, fontWeight: '600', color: COLORS.text, marginTop: 4 },
  detailBadgeRow: { flexDirection: 'row', marginTop: 8 },
  detailPhoto: {
    width: '100%',
    height: 300,
    borderRadius: 10,
    marginTop: 12,
    backgroundColor: COLORS.surface,
  },
  detailTagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  detailTag: {
    backgroundColor: COLORS.goldDim,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  detailTagText: { fontSize: 10, color: COLORS.gold, fontWeight: '600' },
  detailNote: {
    fontSize: 13,
    color: COLORS.text,
    marginTop: 12,
    lineHeight: 19,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: 10,
  },
  detailMeta: { fontSize: 11, color: COLORS.textDim, marginTop: 12, lineHeight: 17 },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 13,
    marginTop: 16,
  },
  detailBtnText: { fontSize: 13, fontWeight: '700', color: '#08251e' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    padding: 10,
  },
  deleteText: { fontSize: 13, color: COLORS.red, fontWeight: '500' },
});