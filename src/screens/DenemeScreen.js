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
import { TIER_CONFIG } from '../constants/config';
import { getSubjects, getTopics, topicStats } from '../constants/examData';
import {
  AYT_SECTIONS,
  CONFIDENCE_LABEL,
  PUANTURU_AYT_DERSLER,
  PUANTURU_LABEL,
  SUBJECT_TOTALS,
  TYT_KEY_SUBJECTS,
  TYT_SECTIONS,
  YEARLY_COEF,
} from '../constants/rankingData';
import {
  autoBlank,
  computeNet,
  computeOBP,
  computeYearlyPuan,
  estimateRanking,
  fmtRank,
} from '../services/rankingService';
import { useExamStore } from '../store/useExamStore';
import { useQuestionStore } from '../store/useQuestionStore';
import { addDays, fmtDate, todayStr } from '../utils/dateUtils';
import { uid } from '../utils/idGenerator';

const MODES = [
  { id: 'konu', label: 'Konu Bazlı', icon: 'format-list-checks' },
  { id: 'genel', label: 'Genel Sonuç', icon: 'clipboard-text-outline' },
  { id: 'siralama', label: 'Sıralama', icon: 'target' },
];
const EXAM_TYPES = ['TYT', 'AYT'];
const PUAN_TURLERI = ['SAY', 'EA', 'SOZ', 'DIL', 'TYT'];

/* ---------- ORTAK PARCALAR ---------- */

function NumInput({ value, onChangeText, placeholder, readOnly }) {
  return (
    <TextInput
      style={[styles.numInput, readOnly && styles.numInputRo]}
      value={String(value)}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={COLORS.textDim}
      keyboardType="numeric"
      editable={!readOnly}
    />
  );
}

function BarTrend({ values, color }) {
  const max = Math.max(1, ...values);
  // Cok cubuk varsa ondalik gostermek okunmaz hale getiriyor.
  const fmt = (v) => (values.length > 8 ? v.toFixed(0) : v.toFixed(1));
  return (
    <View style={styles.trendRow}>
      {values.map((v, i) => (
        <View key={i} style={styles.trendCol}>
          <Text style={styles.trendValue}>{fmt(v)}</Text>
          <View
            style={[
              styles.trendBar,
              { height: Math.max(3, (v / max) * 54), backgroundColor: color },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

function HistoryRow({ title, subtitle, net, onDelete }) {
  return (
    <View style={[styles.card, styles.histRow]}>
      <View style={styles.flex1}>
        <Text style={styles.histTitle}>{title}</Text>
        <Text style={styles.histSub}>{subtitle}</Text>
      </View>
      <View style={styles.histRight}>
        <Text style={styles.histNet}>{net.toFixed(2)}</Text>
        <Pressable hitSlop={8} onPress={onDelete}>
          <MaterialCommunityIcons name="trash-can-outline" size={16} color={COLORS.textDim} />
        </Pressable>
      </View>
    </View>
  );
}

/* ---------- MOD 1: KONU BAZLI ---------- */

function KonuBazli() {
  const examResults = useExamStore((s) => s.examResults);
  const addExamResult = useExamStore((s) => s.addExamResult);
  const deleteExamResult = useExamStore((s) => s.deleteExamResult);

  const [examType, setExamType] = useState('TYT');
  const [subject, setSubject] = useState(() => getSubjects('TYT')[0] || '');
  const [examName, setExamName] = useState('');
  const [correct, setCorrect] = useState('');
  const [wrong, setWrong] = useState('');
  const [blankManual, setBlankManual] = useState('');
  const [wrongTopics, setWrongTopics] = useState([]);
  const [showSubjects, setShowSubjects] = useState(false);
  const [saving, setSaving] = useState(false);

  const subjects = useMemo(() => getSubjects(examType), [examType]);
  const topics = useMemo(() => Object.keys(getTopics(examType, subject)), [examType, subject]);
  const blankAuto = autoBlank(examType, subject, correct, wrong);
  const blank = blankAuto !== null ? String(blankAuto) : blankManual;
  const net = computeNet(correct, wrong);

  const changeExamType = (e) => {
    setExamType(e);
    setSubject(getSubjects(e)[0] || '');
    setWrongTopics([]);
  };

  const toggleTopic = (t) => {
    setWrongTopics((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  };

  const save = async () => {
    if (!subject || saving) return;
    setSaving(true);
    const today = todayStr();
    const er = {
      id: uid(),
      examType,
      subject,
      examName: examName.trim(),
      date: today,
      correct: parseFloat(correct) || 0,
      wrong: parseFloat(wrong) || 0,
      blank: parseFloat(blank) || 0,
      net,
    };
    await addExamResult(er);
    const qStore = useQuestionStore.getState();
    let added = 0;
    for (const t of wrongTopics) {
      const exists = qStore.questions.find(
        (q) => !q.mastered && q.examType === examType && q.subject === subject && q.topic === t
      );
      if (exists) continue;
      const st = topicStats(examType, subject, t);
      // eslint-disable-next-line no-await-in-loop
      await useQuestionStore.getState().addQuestion({
        id: uid(),
        examType,
        subject,
        topic: t,
        tier: st.tier,
        errorTags: [],
        note: er.examName ? `${er.examName} denemesinde yanlış/boş` : 'Denemede yanlış/boş',
        photo: null,
        createdAt: today,
        nextReview: addDays(today, TIER_CONFIG[st.tier].days),
        reviewCount: 0,
        efactor: 2.5,
        repetitions: 0,
        interval: TIER_CONFIG[st.tier].days,
        hardCount: 0,
        mastered: false,
      });
      added += 1;
    }
    setExamName('');
    setCorrect('');
    setWrong('');
    setBlankManual('');
    setWrongTopics([]);
    setSaving(false);
    Alert.alert(
      'Kaydedildi',
      added > 0 ? `Deneme kaydedildi, ${added} konu kumbaraya eklendi.` : 'Deneme kaydedildi.'
    );
  };

  const results = examResults
    .filter((e) => e.examType === examType && e.subject === subject)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Deneme sonucu ekle</Text>
        <Text style={styles.cardSub}>
          Yanlış yaptığın konuları işaretle, tek dokunuşla kumbaraya at.
        </Text>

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
          <Text style={styles.selectText}>{subject || 'Ders seç'}</Text>
          <MaterialCommunityIcons name="chevron-down" size={18} color={COLORS.textDim} />
        </Pressable>

        <Text style={styles.label}>Deneme adı (opsiyonel)</Text>
        <TextInput
          style={styles.textField}
          value={examName}
          onChangeText={setExamName}
          placeholder="ör. 3D Yayınları Deneme 5"
          placeholderTextColor={COLORS.textDim}
        />

        <View style={styles.dybRow}>
          <View style={styles.flex1}>
            <Text style={styles.label}>Doğru</Text>
            <NumInput value={correct} onChangeText={setCorrect} placeholder="0" />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.label}>Yanlış</Text>
            <NumInput value={wrong} onChangeText={setWrong} placeholder="0" />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.label}>Boş{blankAuto !== null ? ' (oto.)' : ''}</Text>
            <NumInput
              value={blank}
              onChangeText={setBlankManual}
              placeholder="0"
              readOnly={blankAuto !== null}
            />
          </View>
        </View>
        <Text style={styles.netLine}>
          Net: <Text style={styles.netStrong}>{net.toFixed(2)}</Text> (4 yanlış 1 doğruyu götürür)
        </Text>

        <Text style={styles.label}>Yanlış / boş yaptığın konular (kumbaraya atılacak)</Text>
        <View style={styles.topicBox}>
          {topics.map((t) => {
            const on = wrongTopics.includes(t);
            return (
              <Pressable key={t} style={styles.topicRow} onPress={() => toggleTopic(t)}>
                <MaterialCommunityIcons
                  name={on ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={18}
                  color={on ? COLORS.gold : COLORS.textDim}
                />
                <Text style={[styles.topicText, on && { color: COLORS.gold }]}>{t}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable style={[styles.saveBtn, saving && styles.saveBtnDisabled]} onPress={save}>
        <Text style={styles.saveBtnText}>
          {saving ? 'Kaydediliyor...' : 'Denemeyi Kaydet ve Kumbaraya At'}
        </Text>
      </Pressable>

      {results.length > 0 ? (
        <View style={[styles.card, { marginTop: 16 }]}>
          <Text style={styles.cardTitle}>{subject} net grafiği</Text>
          <BarTrend values={results.slice(-10).map((r) => r.net)} color={COLORS.gold} />
          <View style={styles.trendDates}>
            <Text style={styles.histSub}>
              {fmtDate(results[Math.max(0, results.length - 10)].date)}
            </Text>
            <Text style={styles.histSub}>{fmtDate(results[results.length - 1].date)}</Text>
          </View>
        </View>
      ) : null}

      {results
        .slice()
        .reverse()
        .map((r) => (
          <HistoryRow
            key={r.id}
            title={r.examName || 'Deneme'}
            subtitle={`${fmtDate(r.date)} · D:${r.correct} Y:${r.wrong} B:${r.blank}`}
            net={r.net}
            onDelete={() =>
              Alert.alert('Sonucu sil', 'Bu deneme sonucu silinecek.', [
                { text: 'Vazgeç', style: 'cancel' },
                { text: 'Sil', style: 'destructive', onPress: () => deleteExamResult(r.id) },
              ])
            }
          />
        ))}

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
                    setWrongTopics([]);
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
    </ScrollView>
  );
}

/* ---------- MOD 2: GENEL DENEME ---------- */

function emptySections(examType) {
  const out = {};
  (examType === 'TYT' ? TYT_SECTIONS : AYT_SECTIONS).forEach((s) => {
    out[s] = { correct: '', wrong: '' };
  });
  return out;
}

function Genel() {
  const generalExams = useExamStore((s) => s.generalExams);
  const addGeneralExam = useExamStore((s) => s.addGeneralExam);
  const deleteGeneralExam = useExamStore((s) => s.deleteGeneralExam);

  const [examType, setExamType] = useState('TYT');
  const [examName, setExamName] = useState('');
  const [sections, setSections] = useState(() => emptySections('TYT'));
  const [saving, setSaving] = useState(false);

  const sectionList = examType === 'TYT' ? TYT_SECTIONS : AYT_SECTIONS;
  const totalNet = sectionList.reduce(
    (sum, sec) => sum + computeNet(sections[sec].correct, sections[sec].wrong),
    0
  );

  const changeExamType = (e) => {
    setExamType(e);
    setSections(emptySections(e));
  };

  const setField = (sec, field, value) => {
    setSections((prev) => ({ ...prev, [sec]: { ...prev[sec], [field]: value } }));
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const sectionsOut = {};
    let total = 0;
    sectionList.forEach((sec) => {
      const s = sections[sec];
      const net = computeNet(s.correct, s.wrong);
      sectionsOut[sec] = {
        correct: parseFloat(s.correct) || 0,
        wrong: parseFloat(s.wrong) || 0,
        blank: autoBlank(examType, sec, s.correct, s.wrong) || 0,
        net,
      };
      total += net;
    });
    await addGeneralExam({
      id: uid(),
      examType,
      examName: examName.trim(),
      date: todayStr(),
      sections: sectionsOut,
      totalNet: total,
    });
    setExamName('');
    setSections(emptySections(examType));
    setSaving(false);
    Alert.alert('Kaydedildi', `Genel deneme kaydedildi. Toplam net: ${total.toFixed(2)}`);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Genel deneme sonucu ekle</Text>
        <Text style={styles.cardSub}>
          Karnendeki gibi bölüm bölüm doğru/yanlış gir, boş ve net otomatik hesaplansın.
        </Text>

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

        <Text style={styles.label}>Deneme adı (opsiyonel)</Text>
        <TextInput
          style={styles.textField}
          value={examName}
          onChangeText={setExamName}
          placeholder="ör. 3D Yayınları Genel Deneme 5"
          placeholderTextColor={COLORS.textDim}
        />

        {sectionList.map((sec) => {
          const s = sections[sec];
          const secNet = computeNet(s.correct, s.wrong);
          const secBlank = autoBlank(examType, sec, s.correct, s.wrong);
          return (
            <View key={sec} style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>
                {sec}{' '}
                <Text style={styles.sectionMeta}>
                  ({SUBJECT_TOTALS[examType][sec]} soru · net: {secNet.toFixed(2)})
                </Text>
              </Text>
              <View style={styles.dybRow}>
                <View style={styles.flex1}>
                  <NumInput
                    value={s.correct}
                    onChangeText={(v) => setField(sec, 'correct', v)}
                    placeholder="D"
                  />
                </View>
                <View style={styles.flex1}>
                  <NumInput
                    value={s.wrong}
                    onChangeText={(v) => setField(sec, 'wrong', v)}
                    placeholder="Y"
                  />
                </View>
                <View style={styles.flex1}>
                  <NumInput value={secBlank === null ? '' : secBlank} placeholder="B" readOnly />
                </View>
              </View>
            </View>
          );
        })}

        <View style={styles.totalBox}>
          <Text style={styles.histSub}>Toplam {examType} Neti</Text>
          <Text style={styles.totalNum}>{totalNet.toFixed(2)}</Text>
        </View>
      </View>

      <Pressable style={[styles.saveBtn, saving && styles.saveBtnDisabled]} onPress={save}>
        <Text style={styles.saveBtnText}>
          {saving ? 'Kaydediliyor...' : 'Genel Deneme Sonucunu Kaydet'}
        </Text>
      </Pressable>

      {EXAM_TYPES.map((et) => {
        const list = generalExams
          .filter((g) => g.examType === et)
          .sort((a, b) => a.date.localeCompare(b.date));
        if (!list.length) return null;
        return (
          <View key={et} style={[styles.card, { marginTop: 16 }]}>
            <Text style={styles.cardTitle}>{et} Toplam Net Grafiği</Text>
            <BarTrend
              values={list.slice(-12).map((g) => g.totalNet)}
              color={et === 'TYT' ? COLORS.silver : COLORS.gold}
            />
            <View style={styles.trendDates}>
              <Text style={styles.histSub}>
                {fmtDate(list[Math.max(0, list.length - 12)].date)}
              </Text>
              <Text style={styles.histSub}>{fmtDate(list[list.length - 1].date)}</Text>
            </View>
          </View>
        );
      })}

      {generalExams
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((g) => (
          <HistoryRow
            key={g.id}
            title={`${g.examType} · ${g.examName || 'Genel Deneme'}`}
            subtitle={fmtDate(g.date)}
            net={g.totalNet}
            onDelete={() =>
              Alert.alert('Sonucu sil', 'Bu genel deneme silinecek.', [
                { text: 'Vazgeç', style: 'cancel' },
                { text: 'Sil', style: 'destructive', onPress: () => deleteGeneralExam(g.id) },
              ])
            }
          />
        ))}
    </ScrollView>
  );
}

/* ---------- MOD 3: SIRALAMA TAHMINI ---------- */

function allDybSubjects() {
  const set = [...TYT_KEY_SUBJECTS];
  Object.values(PUANTURU_AYT_DERSLER).forEach((arr) => {
    arr.forEach((s) => {
      if (!set.includes(s)) set.push(s);
    });
  });
  return set;
}

function emptyDyb() {
  const out = {};
  allDybSubjects().forEach((s) => {
    out[s] = { correct: '', wrong: '' };
  });
  return out;
}

function Siralama() {
  const generalExams = useExamStore((s) => s.generalExams);

  const [puanTuru, setPuanTuru] = useState('SAY');
  const [obpOrtalama, setObpOrtalama] = useState('80');
  const [dyb, setDyb] = useState(emptyDyb);
  const [prefilled, setPrefilled] = useState(false);

  /* Son genel TYT denemesinden TYT derslerini otomatik doldur. */
  useEffect(() => {
    if (prefilled) return;
    const latestTYT = generalExams
      .filter((g) => g.examType === 'TYT')
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!latestTYT) return;
    setDyb((prev) => {
      const next = { ...prev };
      TYT_KEY_SUBJECTS.forEach((s) => {
        if (next[s].correct === '' && next[s].wrong === '' && latestTYT.sections[s]) {
          next[s] = {
            correct: String(latestTYT.sections[s].correct),
            wrong: String(latestTYT.sections[s].wrong),
          };
        }
      });
      return next;
    });
    setPrefilled(true);
  }, [generalExams, prefilled]);

  const aytDersler = PUANTURU_AYT_DERSLER[puanTuru];
  const obpInfo = computeOBP(obpOrtalama);
  const table = YEARLY_COEF[puanTuru];

  const setField = (subj, field, value) => {
    setDyb((prev) => ({ ...prev, [subj]: { ...prev[subj], [field]: value } }));
  };

  const renderSubjectRow = (subj, examTypeOf) => {
    const d = dyb[subj];
    const total = SUBJECT_TOTALS[examTypeOf] && SUBJECT_TOTALS[examTypeOf][subj];
    const b = autoBlank(examTypeOf, subj, d.correct, d.wrong);
    return (
      <View key={subj} style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>
          {subj} {total ? <Text style={styles.sectionMeta}>({total} soru)</Text> : null}
        </Text>
        <View style={styles.dybRow}>
          <View style={styles.flex1}>
            <NumInput
              value={d.correct}
              onChangeText={(v) => setField(subj, 'correct', v)}
              placeholder="D"
            />
          </View>
          <View style={styles.flex1}>
            <NumInput
              value={d.wrong}
              onChangeText={(v) => setField(subj, 'wrong', v)}
              placeholder="Y"
            />
          </View>
          <View style={styles.flex1}>
            <NumInput value={b === null ? '' : b} placeholder="B" readOnly />
          </View>
        </View>
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <MaterialCommunityIcons name="target" size={15} color={COLORS.text} />
          <Text style={styles.cardTitle}>Sıralama Tahmin Sihirbazı</Text>
        </View>
        <Text style={styles.cardSub}>
          Puan, 2019-2025 arası ÖSYM'nin yayınlanan GERÇEK yıllık katsayılarıyla; sıralama, 2019
          yerleştirme puanlarının gerçek kümülatif dağılım eğrisi + yıl bazlı yığılma kaymasıyla
          (log-ölçekli enterpolasyon) hesaplanır. Resmi sonuç değil, tahmindir.
        </Text>

        <Text style={styles.label}>Puan türü</Text>
        <View style={styles.puanTuruWrap}>
          {PUAN_TURLERI.map((p) => (
            <Pressable
              key={p}
              style={[styles.ptChip, puanTuru === p && styles.ptChipActive]}
              onPress={() => setPuanTuru(p)}
            >
              <Text style={[styles.ptChipText, puanTuru === p && styles.ptChipTextActive]}>
                {PUANTURU_LABEL[p]}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.groupHeader}>
          TYT dersleri{prefilled ? ' (son genel TYT denemenden dolduruldu)' : ''}
        </Text>
        {TYT_KEY_SUBJECTS.map((s) => renderSubjectRow(s, 'TYT'))}

        {aytDersler.length > 0 ? (
          <>
            <Text style={styles.groupHeader}>AYT dersleri</Text>
            {aytDersler.map((s) => renderSubjectRow(s, 'AYT'))}
          </>
        ) : null}

        <Text style={styles.label}>Diploma not ortalaman (100 üzerinden, OBP için)</Text>
        <NumInput value={obpOrtalama} onChangeText={setObpOrtalama} placeholder="ör. 80" />
        <Text style={styles.histSub}>
          OBP: {obpInfo.obp.toFixed(0)} · puana katkısı: +{obpInfo.katki.toFixed(1)}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Yıl bazında tahmini sıralaman</Text>
        <Text style={styles.confKey}>
          ●●● gerçek referans · ●●○ yakın tahmin · ●○○ kaba tahmin
        </Text>
        <View style={styles.tableHead}>
          <Text style={[styles.th, styles.wYear]}>Yıl</Text>
          <Text style={[styles.th, styles.wPuan]}>Puan</Text>
          <Text style={[styles.th, styles.wRank]}>Sıralama</Text>
          <Text style={[styles.th, styles.wConf]}>Güven</Text>
        </View>
        {table.years.map((year, idx) => {
          const puan = computeYearlyPuan(puanTuru, idx, dyb, obpInfo.katki);
          const est = estimateRanking(puanTuru, year, puan);
          return (
            <View key={year} style={styles.tableRow}>
              <Text style={[styles.td, styles.wYear]}>{year}</Text>
              <Text style={[styles.td, styles.wPuan]}>{puan.toFixed(1)}</Text>
              <Text style={[styles.td, styles.wRank, { color: COLORS.mint }]}>
                ~{fmtRank(est.rank)}
              </Text>
              <Text style={[styles.tdConf, styles.wConf]}>{CONFIDENCE_LABEL[est.confidence]}</Text>
            </View>
          );
        })}
        <Text style={styles.disclaimer}>
          Her yılın sıralaması o yıla özel katsayı ve yığılma verisiyle ayrı hesaplanır. Kesin
          sonuç için YÖK Atlas'ın net-sıralama aracına da bak.
        </Text>
      </View>
    </ScrollView>
  );
}

/* ---------- ANA EKRAN ---------- */

export default function DenemeScreen() {
  const init = useExamStore((s) => s.init);
  const [mode, setMode] = useState('konu');

  useEffect(() => {
    init();
  }, [init]);

  return (
    <View style={styles.screen}>
      <View style={styles.modeRow}>
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <Pressable
              key={m.id}
              style={[styles.modeBtn, active && styles.modeBtnActive]}
              onPress={() => setMode(m.id)}
            >
              <MaterialCommunityIcons
                name={m.icon}
                size={16}
                color={active ? '#221a08' : COLORS.textDim}
              />
              <Text style={[styles.modeText, active && styles.modeTextActive]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {mode === 'konu' ? <KonuBazli /> : mode === 'genel' ? <Genel /> : <Siralama />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 48 },
  flex1: { flex: 1 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  modeRow: { flexDirection: 'row', gap: 6, padding: 16, paddingBottom: 0 },
  modeBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 9,
  },
  modeBtnActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  modeText: { fontSize: 11, color: COLORS.textDim, fontWeight: '500' },
  modeTextActive: { color: '#221a08', fontWeight: '700' },

  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginBottom: 4 },
  cardSub: { fontSize: 11, color: COLORS.textDim, marginBottom: 4, lineHeight: 16 },
  label: { fontSize: 12, color: COLORS.textDim, marginTop: 12, marginBottom: 5 },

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

  dybRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  numInput: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.text,
    textAlign: 'center',
  },
  numInputRo: { opacity: 0.6 },
  netLine: { fontSize: 12, color: COLORS.textDim, marginTop: 10 },
  netStrong: { color: COLORS.text, fontWeight: '700' },

  topicBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 8,
    maxHeight: 220,
    overflow: 'hidden',
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  topicText: { fontSize: 12, color: COLORS.text, flexShrink: 1 },

  saveBtn: {
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: '#221a08' },

  trendRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 74,
    marginTop: 8,
  },
  trendCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  trendValue: { fontSize: 9, fontWeight: '700', color: COLORS.text, marginBottom: 2 },
  trendBar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  trendDates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },

  histRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  histTitle: { fontSize: 12, fontWeight: '500', color: COLORS.text },
  histSub: { fontSize: 10, color: COLORS.textDim, marginTop: 2 },
  histRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  histNet: { fontSize: 14, fontWeight: '600', color: COLORS.text },

  sectionBlock: { marginTop: 12 },
  sectionTitle: { fontSize: 12, fontWeight: '600', color: COLORS.text, marginBottom: 5 },
  sectionMeta: { fontWeight: '400', color: COLORS.textDim },
  totalBox: {
    backgroundColor: COLORS.surface2,
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  totalNum: { fontSize: 22, fontWeight: '700', color: COLORS.gold, marginTop: 2 },

  puanTuruWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ptChip: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  ptChipActive: { backgroundColor: COLORS.goldDim, borderColor: COLORS.gold },
  ptChipText: { fontSize: 11, color: COLORS.textDim, fontWeight: '500' },
  ptChipTextActive: { color: COLORS.gold, fontWeight: '600' },
  groupHeader: { fontSize: 11, fontWeight: '600', color: COLORS.textDim, marginTop: 16 },

  tableHead: {
    flexDirection: 'row',
    paddingVertical: 6,
    marginTop: 8,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
  },
  th: { fontSize: 11, color: COLORS.textDim },
  td: { fontSize: 12, color: COLORS.text },
  tdConf: { fontSize: 9, color: COLORS.textDim },
  wYear: { width: 44 },
  wPuan: { width: 56 },
  wRank: { flex: 1 },
  wConf: { width: 104, textAlign: 'right' },
  confKey: { fontSize: 10, color: COLORS.textDim, marginTop: 2 },
  disclaimer: { fontSize: 10, color: COLORS.textDim, marginTop: 10, lineHeight: 15 },
});