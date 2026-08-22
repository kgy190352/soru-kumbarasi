import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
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
import { ERROR_TAGS } from '../constants/errorTags';
import { getSubjects, getTopics, getYears, isVerified, topicStats } from '../constants/examData';
import { useExamStore } from '../store/useExamStore';
import { useProfileStore } from '../store/useProfileStore';
import { useQuestionStore } from '../store/useQuestionStore';
import { useSettingsStore } from '../store/useSettingsStore';

const EXAM_TYPES = ['TYT', 'AYT'];
const TIER_WEIGHTS = { kritik: 3, onemli: 2, normal: 1 };

const TAG_ADVICE = {
  'islem-hatasi': 'Bol hız ve işlem pratiği yap; sınavda kritik işlemleri iki kez kontrol et.',
  'formul-unuttum': 'Formül kartları hazırla, her tekrar öncesi 5 dakikalık formül turu at.',
  'kavram-eksigi': 'Konu anlatımına geri dön; temeli kapatmadan yeni soru çözme.',
  'yanlis-okudum': 'Soru köklerinin altını çizerek oku; "değildir/olamaz" tuzaklarına dikkat.',
  'sure-yetmedi': 'Süre tutarak branş denemesi çöz; takıldığın soruyu işaretleyip geç.',
  'dikkatsizlik': 'Acele etme; şıkları elerken kenara kısa notlar al.',
  'hic-bilmiyordum': 'Bu konuları çalışma planının en başına al; sıfırdan konu çalış.',
};

/* ---------- ANALIZ HESAPLARI ---------- */

function computeTagStats(questions) {
  const counts = {};
  let total = 0;
  questions.forEach((q) => {
    (q.errorTags || []).forEach((t) => {
      counts[t] = (counts[t] || 0) + 1;
      total += 1;
    });
  });
  const items = ERROR_TAGS.map((t) => ({
    ...t,
    count: counts[t.id] || 0,
    pct: total ? (counts[t.id] || 0) / total : 0,
  }))
    .filter((i) => i.count > 0)
    .sort((a, b) => b.count - a.count);
  return { total, items };
}

function computeSubjectWeaknesses(questions, examResults) {
  const map = {};
  questions.forEach((q) => {
    if (q.mastered) return;
    const key = `${q.examType} · ${q.subject}`;
    if (!map[key]) {
      map[key] = { key, counts: { kritik: 0, onemli: 0, normal: 0 }, hardSum: 0, score: 0, total: 0 };
    }
    map[key].counts[q.tier] += 1;
    map[key].total += 1;
    map[key].hardSum += q.hardCount || 0;
    map[key].score += (TIER_WEIGHTS[q.tier] || 1) + (q.hardCount || 0) * 2;
  });
  const nets = {};
  (examResults || []).forEach((er) => {
    const key = `${er.examType} · ${er.subject}`;
    if (!nets[key]) nets[key] = [];
    nets[key].push(er.net);
  });
  return Object.values(map)
    .map((s) => ({
      ...s,
      avgNet: nets[s.key] ? nets[s.key].reduce((a, b) => a + b, 0) / nets[s.key].length : null,
    }))
    .sort((a, b) => b.score - a.score);
}

function computeTopicHotspots(questions) {
  const map = {};
  questions.forEach((q) => {
    if (q.mastered) return;
    const key = `${q.examType}|${q.subject}|${q.topic}`;
    if (!map[key]) {
      map[key] = {
        key,
        examType: q.examType,
        subject: q.subject,
        topic: q.topic,
        tier: q.tier,
        count: 0,
        hardSum: 0,
        fromDeneme: 0,
        score: 0,
      };
    }
    map[key].count += 1;
    map[key].hardSum += q.hardCount || 0;
    if ((q.note || '').includes('denemesinde') || q.note === 'Denemede yanlış/boş') {
      map[key].fromDeneme += 1;
    }
    map[key].score += (TIER_WEIGHTS[q.tier] || 1) + (q.hardCount || 0) * 2;
  });
  return Object.values(map)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

/* ---------- ORTAK PARCALAR ---------- */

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

/* ---------- GORUNUM 1: ZAYIFLIK ANALIZI ---------- */

function Analiz() {
  const questions = useQuestionStore((s) => s.questions);
  const examResults = useQuestionStore((s) => s.examResults);

  const tagStats = useMemo(() => computeTagStats(questions), [questions]);
  const weaknesses = useMemo(
    () => computeSubjectWeaknesses(questions, examResults),
    [questions, examResults]
  );
  const hotspots = useMemo(() => computeTopicHotspots(questions), [questions]);

  const topTag = tagStats.items[0];

  if (!questions.length) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.empty}>
          <MaterialCommunityIcons name="chart-donut" size={32} color={COLORS.textDim} />
          <Text style={styles.emptyText}>
            Analiz için henüz veri yok.{'\n'}"Ekle" ve "Deneme" ekranlarından soru biriktirdikçe
            burada nokta atışı zayıflık analizin oluşacak.
          </Text>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {/* NOKTA ATISI ICGORU */}
      {topTag && tagStats.total >= 3 ? (
        <View style={styles.insightCard}>
          <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={COLORS.gold} />
          <View style={styles.flex1}>
            <Text style={styles.insightTitle}>
              Hatalarının %{Math.round(topTag.pct * 100)}'i "{topTag.label}" kaynaklı
            </Text>
            <Text style={styles.insightSub}>{TAG_ADVICE[topTag.id]}</Text>
          </View>
        </View>
      ) : null}

      {/* MIKRO ETIKET DAGILIMI */}
      {tagStats.items.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Hata türü dağılımın</Text>
          <Text style={styles.cardSub}>
            {tagStats.total} etiket · soru eklerken işaretlediğin "neden zorlandın" seçimlerinden
          </Text>
          {tagStats.items.map((t) => (
            <View key={t.id} style={styles.tagBlock}>
              <View style={styles.tagHead}>
                <View style={styles.rowGap}>
                  <MaterialCommunityIcons name={t.icon} size={13} color={COLORS.textDim} />
                  <Text style={styles.tagName}>{t.label}</Text>
                </View>
                <Text style={styles.tagPct}>
                  %{Math.round(t.pct * 100)} · {t.count}
                </Text>
              </View>
              <View style={styles.tagBarBg}>
                <View style={[styles.tagBarFill, { width: `${Math.max(3, t.pct * 100)}%` }]} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Hata türü dağılımın</Text>
          <Text style={styles.cardSub}>
            Henüz mikro etiket yok. Soru eklerken "Neden zorlandın?" etiketlerini işaretlersen
            burada hata profilin çıkar (ör. "hatalarının %70'i formül eksiği").
          </Text>
        </View>
      )}

      {/* DERS BAZLI ZAYIFLIK */}
      {weaknesses.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ders bazlı yük dağılımı</Text>
          <Text style={styles.cardSub}>
            Kumbarandaki aktif soruların kritiklik dağılımı — çubuk ne kadar altın, o ders o kadar
            acil.
          </Text>
          {weaknesses.map((w, idx) => (
            <View key={w.key} style={styles.subjBlock}>
              <View style={styles.tagHead}>
                <Text style={styles.subjName}>
                  {idx + 1}. {w.key}
                </Text>
                <Text style={styles.tagPct}>
                  {w.total} soru{w.avgNet !== null ? ` · ort. net ${w.avgNet.toFixed(1)}` : ''}
                </Text>
              </View>
              <View style={styles.stackBar}>
                {TIER_ORDER.map((t) =>
                  w.counts[t] > 0 ? (
                    <View
                      key={t}
                      style={{
                        flex: w.counts[t],
                        backgroundColor: COLORS[TIER_CONFIG[t].colorKey],
                      }}
                    />
                  ) : null
                )}
              </View>
              <View style={styles.stackLegend}>
                {TIER_ORDER.map((t) =>
                  w.counts[t] > 0 ? (
                    <Text key={t} style={[styles.legendText, { color: COLORS[TIER_CONFIG[t].colorKey] }]}>
                      {TIER_CONFIG[t].label.replace(' Tekrar', '')}: {w.counts[t]}
                    </Text>
                  ) : null
                )}
                {w.hardSum > 0 ? (
                  <Text style={[styles.legendText, { color: COLORS.red }]}>
                    {w.hardSum} kez zorlandın
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {/* KONU HOTSPOT */}
      {hotspots.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>En acil konuların</Text>
          <Text style={styles.cardSub}>
            Kritiklik + zorlanma sayısına göre puanlanmış ilk {hotspots.length} konu.
          </Text>
          {hotspots.map((h, idx) => (
            <View
              key={h.key}
              style={[styles.hotRow, idx < hotspots.length - 1 && styles.hotRowBorder]}
            >
              <View style={styles.flex1}>
                <Text style={styles.hotTopic}>{h.topic}</Text>
                <Text style={styles.hotMeta}>
                  {h.examType} · {h.subject} · {h.count} soru
                  {h.hardSum > 0 ? ` · ${h.hardSum} kez zorlandın` : ''}
                  {h.fromDeneme > 0 ? ` · ${h.fromDeneme} deneme yanlışı` : ''}
                </Text>
              </View>
              <TierBadgeSmall tier={h.tier} />
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

/* ---------- GORUNUM 2: MUFREDAT DAGILIMI ---------- */

function Mufredat() {
  const questions = useQuestionStore((s) => s.questions);
  const customTopics = useSettingsStore((s) => s.customTopics);
  const addCustomTopic = useSettingsStore((s) => s.addCustomTopic);
  const deleteCustomTopic = useSettingsStore((s) => s.deleteCustomTopic);

  const [examType, setExamType] = useState('TYT');
  const [subject, setSubject] = useState(() => getSubjects('TYT')[0] || '');
  const [showSubjects, setShowSubjects] = useState(false);
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVals, setNewVals] = useState('');

  const subjects = useMemo(() => getSubjects(examType, customTopics), [examType, customTopics]);
  const topics = useMemo(
    () => getTopics(examType, subject, customTopics),
    [examType, subject, customTopics]
  );
  const years = getYears(examType, subject);
  const customSubj = (customTopics[examType] && customTopics[examType][subject]) || {};

  const activeBySubjectTopic = useMemo(() => {
    const m = {};
    questions.forEach((q) => {
      if (q.mastered) return;
      m[`${q.examType}|${q.subject}|${q.topic}`] =
        (m[`${q.examType}|${q.subject}|${q.topic}`] || 0) + 1;
    });
    return m;
  }, [questions]);

  const topicNames = Object.keys(topics).sort((a, b) => {
    const ta = topics[a].reduce((x, y) => x + y, 0);
    const tb = topics[b].reduce((x, y) => x + y, 0);
    return tb - ta;
  });

  const changeExamType = (e) => {
    setExamType(e);
    setSubject(getSubjects(e, customTopics)[0] || '');
  };

  const saveNewTopic = async () => {
    const name = newName.trim();
    const raw = newVals.trim();
    if (!name || !raw) return;
    let vals = raw.split(',').map((v) => {
      const n = parseInt(v.trim(), 10);
      return Number.isNaN(n) ? 0 : n;
    });
    while (vals.length < years.length) vals.push(0);
    vals = vals.slice(0, years.length);
    await addCustomTopic(examType, subject, name, vals, null);
    setNewName('');
    setNewVals('');
    setShowAddTopic(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.label}>Sınav türü</Text>
        <View style={styles.segmentRow}>
          {EXAM_TYPES.map((e) => (
            <Pressable
              key={e}
              style={[styles.segment, examType === e && styles.segmentActive]}
              onPress={() => changeExamType(e)}
            >
              <Text style={[styles.segmentText, examType === e && styles.segmentTextActive]}>
                {e}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Ders</Text>
        <Pressable style={styles.selectField} onPress={() => setShowSubjects(true)}>
          <Text style={styles.selectText}>{subject}</Text>
          <MaterialCommunityIcons name="chevron-down" size={18} color={COLORS.textDim} />
        </Pressable>
      </View>

      <View style={styles.rowGap}>
        <MaterialCommunityIcons
          name={isVerified(examType, subject) ? 'shield-check' : 'information-outline'}
          size={13}
          color={isVerified(examType, subject) ? COLORS.mint : COLORS.textDim}
        />
        <Text
          style={[
            styles.verifyText,
            { color: isVerified(examType, subject) ? COLORS.mint : COLORS.textDim },
          ]}
        >
          {isVerified(examType, subject)
            ? 'Bu dersin verisi resmi yıllara göre soru dağılımı belgelerinden alınmıştır.'
            : 'Bu dersin verisi temsilidir; aşağıdan kendi verini ekleyebilirsin.'}
        </Text>
      </View>

      {topicNames.map((name) => {
        const st = topicStats(examType, subject, name, customTopics);
        const cfg = TIER_CONFIG[st.tier];
        const maxV = Math.max(1, ...st.yearsArr);
        const isCustom = Object.prototype.hasOwnProperty.call(customSubj, name);
        const activeCount = activeBySubjectTopic[`${examType}|${subject}|${name}`] || 0;
        return (
          <View key={name} style={styles.card}>
            <View style={styles.topicHead}>
              <Text style={styles.topicName} numberOfLines={2}>
                {name}
                {isCustom ? <Text style={styles.customMark}> (eklendi)</Text> : null}
              </Text>
              <View style={styles.rowGap}>
                <TierBadgeSmall tier={st.tier} />
                {isCustom ? (
                  <Pressable
                    hitSlop={8}
                    onPress={() =>
                      Alert.alert('Konuyu sil', `"${name}" konusu ve verileri silinecek.`, [
                        { text: 'Vazgeç', style: 'cancel' },
                        {
                          text: 'Sil',
                          style: 'destructive',
                          onPress: () => deleteCustomTopic(examType, subject, name),
                        },
                      ])
                    }
                  >
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={15}
                      color={COLORS.textDim}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>
            <View style={styles.yearBarRow}>
              {st.yearsArr.map((v, i) => (
                <View key={st.years[i]} style={styles.yearCol}>
                  <Text style={styles.yearValue}>{v}</Text>
                  <View
                    style={[
                      styles.yearBar,
                      {
                        height: Math.max(3, (v / maxV) * 44),
                        backgroundColor: v > 0 ? COLORS[cfg.colorKey] : COLORS.surface2,
                      },
                    ]}
                  />
                  <Text style={styles.yearLabel}>{String(st.years[i]).slice(2)}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.topicMeta}>
              Toplam {st.total} soru · {st.withQ}/{st.years.length} yılda çıktı
              {activeCount > 0 ? ` · kumbarada ${activeCount} aktif soru` : ''}
            </Text>
          </View>
        );
      })}

      <Pressable style={styles.addTopicBtn} onPress={() => setShowAddTopic(true)}>
        <MaterialCommunityIcons name="plus" size={16} color={COLORS.text} />
        <Text style={styles.addTopicText}>Yeni konu / veri ekle</Text>
      </Pressable>

      {/* DERS SECIMI */}
      <Modal
        visible={showSubjects}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSubjects(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowSubjects(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Ders seç</Text>
            <FlatList
              data={subjects}
              keyExtractor={(i) => i}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.optionRow, item === subject && styles.optionRowActive]}
                  onPress={() => {
                    setSubject(item);
                    setShowSubjects(false);
                  }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      item === subject && { color: COLORS.gold, fontWeight: '600' },
                    ]}
                  >
                    {item}
                  </Text>
                  {item === subject ? (
                    <MaterialCommunityIcons name="check" size={16} color={COLORS.gold} />
                  ) : null}
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>

      {/* YENI KONU EKLE */}
      <Modal
        visible={showAddTopic}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddTopic(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowAddTopic(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <Text style={styles.modalTitle}>Yeni konu / veri ekle</Text>
            <Text style={styles.label}>Konu adı</Text>
            <TextInput
              style={styles.textField}
              value={newName}
              onChangeText={setNewName}
              placeholder="ör. Türev Uygulamaları"
              placeholderTextColor={COLORS.textDim}
            />
            <Text style={styles.label}>
              {years.join(', ')} yıllarına ait soru sayıları (virgülle, sırayla)
            </Text>
            <TextInput
              style={styles.textField}
              value={newVals}
              onChangeText={setNewVals}
              placeholder={years.map(() => 1).join(',')}
              placeholderTextColor={COLORS.textDim}
              keyboardType="numbers-and-punctuation"
            />
            <Text style={styles.addHint}>
              Gerçek ÖSYM kitapçıklarından veya güvendiğin bir kaynaktan aldığın sayıları gir.
            </Text>
            <Pressable style={styles.saveBtn} onPress={saveNewTopic}>
              <Text style={styles.saveBtnText}>Kaydet</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

/* ---------- ANA EKRAN ---------- */

export default function TopicsScreen() {
  const initQuestions = useQuestionStore((s) => s.init);
  const initExams = useExamStore((s) => s.init);
  const initSettings = useSettingsStore((s) => s.init);
  const mode = useProfileStore((s) => s.mode);
  const isYks = mode === 'YKS';
  const [view, setView] = useState('analiz');

  useEffect(() => {
    initQuestions();
    initExams();
    initSettings();
  }, [initQuestions, initExams, initSettings]);

  return (
    <View style={styles.screen}>
      {/* Mufredat dagilimi 2018-2025 YKS soru istatistiklerine dayanir;
          diger sinavlarda bu veri olmadigi icin secim sunulmaz. */}
      {isYks ? (
      <View style={styles.viewRow}>
        <Pressable
          style={[styles.viewBtn, view === 'analiz' && styles.viewBtnActive]}
          onPress={() => setView('analiz')}
        >
          <MaterialCommunityIcons
            name="chart-donut"
            size={15}
            color={view === 'analiz' ? '#221a08' : COLORS.textDim}
          />
          <Text style={[styles.viewText, view === 'analiz' && styles.viewTextActive]}>
            Zayıflık Analizi
          </Text>
        </Pressable>
        <Pressable
          style={[styles.viewBtn, view === 'mufredat' && styles.viewBtnActive]}
          onPress={() => setView('mufredat')}
        >
          <MaterialCommunityIcons
            name="chart-bar"
            size={15}
            color={view === 'mufredat' ? '#221a08' : COLORS.textDim}
          />
          <Text style={[styles.viewText, view === 'mufredat' && styles.viewTextActive]}>
            Müfredat Dağılımı
          </Text>
        </Pressable>
      </View>
      ) : null}
      {!isYks || view === 'analiz' ? <Analiz /> : <Mufredat />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 48 },
  flex1: { flex: 1 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  viewRow: { flexDirection: 'row', gap: 6, padding: 16, paddingBottom: 0 },
  viewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 10,
  },
  viewBtnActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  viewText: { fontSize: 12, color: COLORS.textDim, fontWeight: '500' },
  viewTextActive: { color: '#221a08', fontWeight: '700' },

  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginBottom: 3 },
  cardSub: { fontSize: 11, color: COLORS.textDim, lineHeight: 16, marginBottom: 6 },
  label: { fontSize: 12, color: COLORS.textDim, marginTop: 10, marginBottom: 5 },

  insightCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: COLORS.goldDim,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  insightTitle: { fontSize: 13, fontWeight: '700', color: COLORS.gold },
  insightSub: { fontSize: 11, color: COLORS.text, marginTop: 4, lineHeight: 16 },

  tagBlock: { marginTop: 10 },
  tagHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  tagName: { fontSize: 12, color: COLORS.text },
  tagPct: { fontSize: 11, color: COLORS.textDim },
  tagBarBg: {
    height: 8,
    backgroundColor: COLORS.surface2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  tagBarFill: { height: 8, backgroundColor: COLORS.gold, borderRadius: 4 },

  subjBlock: { marginTop: 12 },
  subjName: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  stackBar: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: COLORS.surface2,
  },
  stackLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 5 },
  legendText: { fontSize: 10 },

  hotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  hotRowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  hotTopic: { fontSize: 13, fontWeight: '500', color: COLORS.text },
  hotMeta: { fontSize: 10, color: COLORS.textDim, marginTop: 2 },

  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText: { fontSize: 10, fontWeight: '600' },

  segmentRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 3,
    gap: 3,
  },
  segment: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentActive: { backgroundColor: COLORS.gold },
  segmentText: { fontSize: 13, fontWeight: '600', color: COLORS.textDim },
  segmentTextActive: { color: '#221a08' },

  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  selectText: { fontSize: 13, color: COLORS.text, flexShrink: 1 },
  textField: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.text,
  },

  verifyText: { fontSize: 11, flex: 1, marginBottom: 12, lineHeight: 15 },

  topicHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  topicName: { fontSize: 13, fontWeight: '500', color: COLORS.text, flex: 1 },
  customMark: { fontSize: 9, color: COLORS.textDim, fontWeight: '400' },
  yearBarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 64,
    marginTop: 10,
    marginBottom: 18,
  },
  yearCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  yearBar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  yearValue: { fontSize: 10, fontWeight: '700', color: COLORS.text, marginBottom: 2 },
  yearLabel: { position: 'absolute', bottom: -16, fontSize: 9, color: COLORS.textDim },
  topicMeta: { fontSize: 11, color: COLORS.textDim },

  addTopicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 13,
  },
  addTopicText: { fontSize: 13, color: COLORS.text, fontWeight: '500' },
  addHint: { fontSize: 10, color: COLORS.textDim, marginTop: 6, lineHeight: 14 },

  saveBtn: {
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  saveBtnText: { fontSize: 13, fontWeight: '700', color: '#221a08' },

  empty: { alignItems: 'center', paddingVertical: 60, gap: 10 },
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
    maxHeight: '75%',
  },
  modalTitle: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 6 },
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
});