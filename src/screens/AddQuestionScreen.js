import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { getActiveApiBase } from '../api/client';
import { predictFromPhoto, sendTrainingFeedback } from '../api/ocrService';
import { COLORS } from '../constants/colors';
import { TIER_CONFIG, TIER_ORDER } from '../constants/config';
import { ERROR_TAGS } from '../constants/errorTags';
import { getSubjects, getTopics, isVerified, topicStats } from '../constants/examData';
import { useProfileStore } from '../store/useProfileStore';
import { useQuestionStore } from '../store/useQuestionStore';
import { addDays, todayStr } from '../utils/dateUtils';
import { uid } from '../utils/idGenerator';

const EXAM_TYPES = ['TYT', 'AYT'];

export default function AddQuestionScreen() {
  const addQuestion = useQuestionStore((s) => s.addQuestion);
  const questions = useQuestionStore((s) => s.questions);
  const mode = useProfileStore((s) => s.mode);
  const examName = useProfileStore((s) => s.examName);
  const isYks = mode === 'YKS';

  /* GENEL modda ders/konu serbest metin olarak girilir. */
  const [freeSubject, setFreeSubject] = useState('');
  const [freeTopic, setFreeTopic] = useState('');

  const [examType, setExamType] = useState('TYT');
  const [subject, setSubject] = useState(() => getSubjects('TYT')[0] || '');
  const [topic, setTopic] = useState(
    () => Object.keys(getTopics('TYT', getSubjects('TYT')[0] || ''))[0] || ''
  );
  const [tierOverride, setTierOverride] = useState(null);
  const [selectedTags, setSelectedTags] = useState([]);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const [picker, setPicker] = useState(null); // 'subject' | 'topic' | null
  const [saving, setSaving] = useState(false);

  /* AI durumu */
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPredictions, setAiPredictions] = useState([]);
  const [aiApplied, setAiApplied] = useState(null); // uygulanan tahmin
  const [aiError, setAiError] = useState(null); // { message } | null
  const [ocrText, setOcrText] = useState('');

  const subjects = useMemo(() => getSubjects(examType), [examType]);

  /* Daha once yazdigi ders/konular: her seferinde elle yazmasin. */
  const usedSubjects = useMemo(() => {
    const out = [];
    questions.forEach((q) => {
      if (q.subject && !out.includes(q.subject)) out.push(q.subject);
    });
    return out.slice(0, 12);
  }, [questions]);
  const usedTopics = useMemo(() => {
    const out = [];
    questions.forEach((q) => {
      if (q.topic && (!freeSubject || q.subject === freeSubject) && !out.includes(q.topic)) {
        out.push(q.topic);
      }
    });
    return out.slice(0, 12);
  }, [questions, freeSubject]);
  const topics = useMemo(
    () => Object.keys(getTopics(examType, subject)),
    [examType, subject]
  );
  const stats = useMemo(
    () => topicStats(examType, subject, topic),
    [examType, subject, topic]
  );
  const autoTier = stats.tier;
  const tier = tierOverride || autoTier;
  const tierCfg = TIER_CONFIG[tier];
  const maxYearVal = Math.max(1, ...stats.yearsArr);

  const changeExamType = (e) => {
    const firstSubject = getSubjects(e)[0] || '';
    setExamType(e);
    setSubject(firstSubject);
    setTopic(Object.keys(getTopics(e, firstSubject))[0] || '');
    setTierOverride(null);
  };

  const changeSubject = (s) => {
    setSubject(s);
    setTopic(Object.keys(getTopics(examType, s))[0] || '');
    setTierOverride(null);
    setPicker(null);
  };

  const changeTopic = (t) => {
    setTopic(t);
    setTierOverride(null);
    setPicker(null);
  };

  const toggleTag = (id) => {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  /* Tahmin gecerliyse (yerel mufredatta varsa) formu doldurur. */
  const applyPrediction = (p) => {
    if (!getSubjects(p.examType).includes(p.subject)) return false;
    if (!Object.keys(getTopics(p.examType, p.subject)).includes(p.topic)) return false;
    setExamType(p.examType);
    setSubject(p.subject);
    setTopic(p.topic);
    setTierOverride(null);
    setAiApplied(p);
    return true;
  };

  /* Fotografi backend'e gonder: OCR + sinir agi tahmini. */
  const analyzePhoto = async (uri) => {
    if (!isYks) return; // GENEL modda yapay zeka tahmini kapali
    setAiLoading(true);
    setAiError(null);
    setAiPredictions([]);
    setAiApplied(null);
    setOcrText('');
    try {
      const res = await predictFromPhoto(uri);
      setOcrText(res.ocr_text || '');
      const preds = res.predictions || [];
      setAiPredictions(preds);
      for (const p of preds) {
        if (applyPrediction(p)) break; // ilk gecerli tahmini otomatik uygula
      }
    } catch (e) {
      setAiError({ message: e.message || 'Bilinmeyen hata' });
    } finally {
      setAiLoading(false);
    }
  };

  const pickFromCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('İzin gerekli', 'Soru fotoğrafı çekmek için kamera iznine ihtiyaç var. Ayarlar > Uygulamalar bölümünden izin verebilirsin.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      allowsEditing: false,
    });
    if (!result.canceled) {
      setPhoto(result.assets[0].uri);
      analyzePhoto(result.assets[0].uri);
    }
  };

  const pickFromGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('İzin gerekli', 'Galeriden fotoğraf seçmek için izne ihtiyaç var. Ayarlar > Uygulamalar bölümünden izin verebilirsin.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      allowsEditing: false,
    });
    if (!result.canceled) {
      setPhoto(result.assets[0].uri);
      analyzePhoto(result.assets[0].uri);
    }
  };

  const clearPhoto = () => {
    setPhoto(null);
    setAiPredictions([]);
    setAiApplied(null);
    setAiError(null);
    setOcrText('');
  };

  const effSubject = isYks ? subject : freeSubject.trim();
  const effTopic = isYks ? topic : freeTopic.trim();
  const effTier = isYks ? tier : tierOverride || 'onemli';

  const save = async () => {
    if (!effSubject || !effTopic || saving) return;
    setSaving(true);
    const today = todayStr();
    const q = {
      id: uid(),
      examType: isYks ? examType : examName,
      subject: effSubject,
      topic: effTopic,
      tier: effTier,
      errorTags: selectedTags,
      note: note.trim(),
      photo,
      ocrText: ocrText || null,
      createdAt: today,
      nextReview: addDays(today, TIER_CONFIG[effTier].days),
      reviewCount: 0,
      efactor: 2.5,
      repetitions: 0,
      interval: TIER_CONFIG[effTier].days,
      hardCount: 0,
      mastered: false,
    };
    await addQuestion(q);
    /* Egitim dongusu: OCR metni + ogrencinin ONAYLADIGI etiket
       backend'deki training_data.jsonl'a eklenir. */
    if (isYks && ocrText) {
      sendTrainingFeedback({ text: ocrText, examType, subject, topic });
    }
    setNote('');
    clearPhoto();
    setSelectedTags([]);
    setTierOverride(null);
    setFreeTopic('');
    setSaving(false);
    router.navigate('/');
  };

  const pickerOptions = picker === 'subject' ? subjects : topics;
  const pickerCurrent = picker === 'subject' ? subject : topic;
  const onPickerSelect = picker === 'subject' ? changeSubject : changeTopic;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* FOTOGRAF + AI (en ustte: once fotograf, AI formu doldursun) */}
      <Text style={styles.label}>Fotoğraf</Text>
      {photo ? (
        <View>
          <Image source={{ uri: photo }} style={styles.photoPreview} resizeMode="cover" />
          <Pressable style={styles.photoRemove} onPress={clearPhoto}>
            <MaterialCommunityIcons name="close" size={14} color={COLORS.text} />
            <Text style={styles.photoRemoveText}>Fotoğrafı kaldır</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.photoBtnRow}>
          <Pressable style={styles.photoBtn} onPress={pickFromCamera}>
            <MaterialCommunityIcons name="camera-outline" size={20} color={COLORS.text} />
            <Text style={styles.photoBtnText}>Kamera</Text>
          </Pressable>
          <Pressable style={styles.photoBtn} onPress={pickFromGallery}>
            <MaterialCommunityIcons name="image-multiple-outline" size={20} color={COLORS.text} />
            <Text style={styles.photoBtnText}>Galeri</Text>
          </Pressable>
        </View>
      )}

      {/* AI PANELI - sadece YKS modunda */}
      {isYks && aiLoading ? (
        <View style={styles.aiCard}>
          <ActivityIndicator size="small" color={COLORS.gold} />
          <Text style={styles.aiLoadingText}>Fotoğraf analiz ediliyor (OCR + sinir ağı)...</Text>
        </View>
      ) : null}
      {isYks && !aiLoading && aiApplied ? (
        <View style={styles.aiCard}>
          <MaterialCommunityIcons name="robot-outline" size={16} color={COLORS.gold} />
          <View style={styles.flex1}>
            <Text style={styles.aiTitle}>
              AI doldurdu: {aiApplied.examType} · {aiApplied.subject} · {aiApplied.topic} (%
              {Math.round(aiApplied.confidence * 100)})
            </Text>
            <Text style={styles.aiSub}>Yanlışsa aşağıdan elle düzelt — düzeltmen modeli eğitir.</Text>
          </View>
        </View>
      ) : null}
      {isYks && !aiLoading && !aiApplied && aiPredictions.length > 0 ? (
        <View style={styles.aiCard}>
          <MaterialCommunityIcons name="robot-confused-outline" size={16} color={COLORS.textDim} />
          <Text style={[styles.aiSub, styles.flex1]}>
            AI emin olamadı, aşağıdan elle seç.
          </Text>
        </View>
      ) : null}
      {isYks && !aiLoading && aiPredictions.length > 1 ? (
        <View style={styles.aiAltWrap}>
          {aiPredictions.map((p) => {
            const isApplied =
              aiApplied &&
              aiApplied.subject === p.subject &&
              aiApplied.topic === p.topic &&
              aiApplied.examType === p.examType;
            return (
              <Pressable
                key={`${p.examType}|${p.subject}|${p.topic}`}
                style={[styles.aiAltChip, isApplied && styles.aiAltChipOn]}
                onPress={() => applyPrediction(p)}
              >
                <Text style={[styles.aiAltText, isApplied && { color: COLORS.gold }]}>
                  {p.subject} · {p.topic} %{Math.round(p.confidence * 100)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {isYks && aiError ? (
        <View style={styles.aiCard}>
          <MaterialCommunityIcons name="server-off" size={16} color={COLORS.red} />
          <View style={styles.flex1}>
            <Text style={styles.aiSub}>AI tahmini yapılamadı — elle seçerek devam edebilirsin.</Text>
            <Text style={styles.aiErrDetail}>{aiError.message}</Text>
            <Text style={styles.aiErrDetail}>Adres: {getActiveApiBase()}</Text>
          </View>
        </View>
      ) : null}

      {/* SINAV TURU - sadece YKS (TYT/AYT ayrimi) */}
      {isYks ? (
      <>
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

      {/* DERS / KONU */}
      <Text style={styles.label}>Ders</Text>
      <Pressable style={styles.selectField} onPress={() => setPicker('subject')}>
        <Text style={styles.selectText}>{subject || 'Ders seç'}</Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color={COLORS.textDim} />
      </Pressable>

      <Text style={styles.label}>Konu</Text>
      <Pressable style={styles.selectField} onPress={() => setPicker('topic')}>
        <Text style={styles.selectText} numberOfLines={1}>
          {topic || 'Konu seç'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color={COLORS.textDim} />
      </Pressable>

      {/* KONU ISTATISTIGI + YIL GRAFIGI - YKS mufredat verisine dayanir */}
      {isYks && topic ? (
        <View style={styles.statBox}>
          <View style={styles.yearBarRow}>
            {stats.yearsArr.map((v, i) => (
              <View key={stats.years[i]} style={styles.yearCol}>
                <Text style={styles.yearValue}>{v}</Text>
                <View
                  style={[
                    styles.yearBar,
                    {
                      height: 4 + (v / maxYearVal) * 36,
                      backgroundColor: v > 0 ? COLORS[tierCfg.colorKey] : COLORS.surface2,
                    },
                  ]}
                />
                <Text style={styles.yearLabel}>{String(stats.years[i]).slice(2)}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.statText}>
            Son {stats.years.length} yılda {stats.withQ}/{stats.years.length} sınavda çıktı,
            toplam {stats.total} soru.{' '}
            {isVerified(examType, subject) ? '(ÖSYM/MEB verisi)' : '(temsili veri)'}
          </Text>
        </View>
      ) : null}

      </>
      ) : (
      /* GENEL MOD: ders ve konu serbest metin */
      <>
        <Text style={styles.label}>Ders / alan</Text>
        <TextInput
          style={styles.freeField}
          value={freeSubject}
          onChangeText={setFreeSubject}
          placeholder="ör. Genel Yetenek, Anatomi, Grammar"
          placeholderTextColor={COLORS.textDim}
          maxLength={40}
        />
        {usedSubjects.length > 0 ? (
          <View style={styles.chipWrap}>
            {usedSubjects.map((sName) => (
              <Pressable
                key={sName}
                style={[styles.pickChip, freeSubject === sName && styles.pickChipOn]}
                onPress={() => setFreeSubject(sName)}
              >
                <Text
                  style={[styles.pickChipText, freeSubject === sName && { color: COLORS.gold }]}
                >
                  {sName}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Text style={styles.label}>Konu</Text>
        <TextInput
          style={styles.freeField}
          value={freeTopic}
          onChangeText={setFreeTopic}
          placeholder="ör. Sözel Mantık, Kalp Anatomisi, Tenses"
          placeholderTextColor={COLORS.textDim}
          maxLength={50}
        />
        {usedTopics.length > 0 ? (
          <View style={styles.chipWrap}>
            {usedTopics.map((tName) => (
              <Pressable
                key={tName}
                style={[styles.pickChip, freeTopic === tName && styles.pickChipOn]}
                onPress={() => setFreeTopic(tName)}
              >
                <Text style={[styles.pickChipText, freeTopic === tName && { color: COLORS.gold }]}>
                  {tName}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </>
      )}

      {/* ZORLUK / ONEM (SM-2 TIER) */}
      <Text style={styles.label}>Tekrar önceliği</Text>
      <View style={styles.tierRow}>
        {TIER_ORDER.map((t) => {
          const cfg = TIER_CONFIG[t];
          const isActive = effTier === t;
          return (
            <Pressable
              key={t}
              style={[
                styles.tierChip,
                { borderColor: COLORS[cfg.colorKey] },
                isActive && { backgroundColor: COLORS[cfg.dimKey] },
              ]}
              onPress={() => setTierOverride(t)}
            >
              <MaterialCommunityIcons
                name={cfg.icon}
                size={14}
                color={isActive ? COLORS[cfg.colorKey] : COLORS.textDim}
              />
              <Text
                style={[
                  styles.tierChipText,
                  { color: isActive ? COLORS[cfg.colorKey] : COLORS.textDim },
                ]}
              >
                {cfg.label.replace(' Tekrar', '')}
              </Text>
              <Text style={styles.tierChipDays}>
                {cfg.days} gün{isYks && t === autoTier ? ' · önerilen' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* MIKRO ETIKETLER */}
      <Text style={styles.label}>Neden zorlandın? (birden fazla seçebilirsin)</Text>
      <View style={styles.tagWrap}>
        {ERROR_TAGS.map((t) => {
          const isOn = selectedTags.includes(t.id);
          return (
            <Pressable
              key={t.id}
              style={[styles.tagChip, isOn && styles.tagChipOn]}
              onPress={() => toggleTag(t.id)}
            >
              <MaterialCommunityIcons
                name={t.icon}
                size={13}
                color={isOn ? COLORS.gold : COLORS.textDim}
              />
              <Text style={[styles.tagText, isOn && { color: COLORS.gold }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* NOT */}
      <Text style={styles.label}>Not (opsiyonel)</Text>
      <TextInput
        style={styles.noteInput}
        value={note}
        onChangeText={setNote}
        placeholder="Neden zorlandın, hangi adımda takıldın?"
        placeholderTextColor={COLORS.textDim}
        multiline
      />

      {/* KAYDET */}
      <Pressable
        style={[styles.saveBtn, (!effSubject || !effTopic || saving) && styles.saveBtnDisabled]}
        onPress={save}
      >
        <MaterialCommunityIcons name="piggy-bank" size={18} color="#221a08" />
        <Text style={styles.saveBtnText}>{saving ? 'Kaydediliyor...' : 'Kumbaraya At'}</Text>
      </Pressable>

      {/* DERS / KONU SECIM MODALI */}
      <Modal
        visible={!!picker}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPicker(null)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {picker === 'subject' ? 'Ders seç' : 'Konu seç'}
            </Text>
            <FlatList
              data={pickerOptions}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.optionRow, item === pickerCurrent && styles.optionRowActive]}
                  onPress={() => onPickerSelect(item)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      item === pickerCurrent && { color: COLORS.gold, fontWeight: '600' },
                    ]}
                  >
                    {item}
                  </Text>
                  {item === pickerCurrent ? (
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 48 },
  flex1: { flex: 1 },
  label: { fontSize: 12, color: COLORS.textDim, marginTop: 16, marginBottom: 6 },

  aiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  aiLoadingText: { fontSize: 12, color: COLORS.textDim, flex: 1 },
  aiTitle: { fontSize: 12, fontWeight: '700', color: COLORS.gold },
  aiSub: { fontSize: 11, color: COLORS.textDim, marginTop: 2, lineHeight: 15 },
  aiErrDetail: { fontSize: 10, color: COLORS.red, marginTop: 3 },
  aiAltWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  aiAltChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  aiAltChipOn: { borderColor: COLORS.gold, backgroundColor: COLORS.goldDim },
  aiAltText: { fontSize: 10, color: COLORS.textDim },

  segmentRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 3,
    gap: 3,
  },
  segment: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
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

  statBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  yearBarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 62,
    marginBottom: 18,
  },
  yearCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  yearBar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  yearValue: { fontSize: 10, fontWeight: '700', color: COLORS.text, marginBottom: 2 },
  yearLabel: {
    position: 'absolute',
    bottom: -16,
    fontSize: 9,
    color: COLORS.textDim,
  },
  statText: { fontSize: 11, color: COLORS.textDim, lineHeight: 16 },

  freeField: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
    color: COLORS.text,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pickChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pickChipOn: { borderColor: COLORS.gold, backgroundColor: COLORS.goldDim },
  pickChipText: { fontSize: 11, color: COLORS.textDim },
  tierRow: { flexDirection: 'row', gap: 8 },
  tierChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.surface,
  },
  tierChipText: { fontSize: 12, fontWeight: '600' },
  tierChipDays: { fontSize: 9, color: COLORS.textDim },

  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  tagChipOn: { borderColor: COLORS.gold, backgroundColor: COLORS.goldDim },
  tagText: { fontSize: 12, color: COLORS.textDim },

  photoBtnRow: { flexDirection: 'row', gap: 8 },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 14,
  },
  photoBtnText: { fontSize: 13, color: COLORS.text, fontWeight: '500' },
  photoPreview: { width: '100%', height: 200, borderRadius: 10 },
  photoRemove: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 8,
    padding: 8,
  },
  photoRemoveText: { fontSize: 12, color: COLORS.text },

  noteInput: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
    color: COLORS.text,
    minHeight: 70,
    textAlignVertical: 'top',
  },

  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingVertical: 14,
    marginTop: 20,
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: '#221a08' },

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
});