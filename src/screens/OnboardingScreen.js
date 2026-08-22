import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
    Pressable,
    ScrollView, StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { COLORS } from '../constants/colors';
import { EXAM_PRESETS, useProfileStore } from '../store/useProfileStore';

export default function OnboardingScreen() {
  const setExam = useProfileStore((s) => s.setExam);
  const completeOnboarding = useProfileStore((s) => s.completeOnboarding);

  const [selected, setSelected] = useState('YKS');
  const [customName, setCustomName] = useState('');
  const [dateText, setDateText] = useState('');

  const preset = EXAM_PRESETS.find((p) => p.id === selected);
  const isYksChoice = selected === 'YKS';
  const isOther = selected === 'DIGER';

  const start = async () => {
    // Tarihi dogrula: bos olabilir, doluysa YYYY-AA-GG olmali
    let examDate = null;
    const t = dateText.trim();
    if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) examDate = t;

    await setExam({
      examId: selected,
      examName: isOther ? customName.trim() || 'Sınavım' : preset.label,
      examDate,
    });
    await completeOnboarding();
    router.replace('/');
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <MaterialCommunityIcons name="piggy-bank" size={38} color={COLORS.gold} />
        <Text style={styles.title}>Soru Kumbarası</Text>
        <Text style={styles.subtitle}>
          Zorlandığın soruları biriktir, unutmadan tekrar et.
        </Text>
      </View>

      <Text style={styles.question}>Neye hazırlanıyorsun?</Text>
      <Text style={styles.hint}>
        Seçimine göre uygulamayı sana uyarlıyorum. Sonradan Kütüphane sekmesinden
        değiştirebilirsin.
      </Text>

      {EXAM_PRESETS.map((p) => {
        const on = selected === p.id;
        return (
          <Pressable
            key={p.id}
            style={[styles.option, on && styles.optionOn]}
            onPress={() => setSelected(p.id)}
          >
            <MaterialCommunityIcons
              name={on ? 'radiobox-marked' : 'radiobox-blank'}
              size={20}
              color={on ? COLORS.gold : COLORS.textDim}
            />
            <View style={styles.flex1}>
              <Text style={[styles.optionLabel, on && { color: COLORS.gold }]}>{p.label}</Text>
              <Text style={styles.optionSub}>{p.sub}</Text>
            </View>
            {p.mode === 'YKS' ? (
              <View style={styles.fullBadge}>
                <Text style={styles.fullBadgeText}>Tam sürüm</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      {isOther ? (
        <TextInput
          style={styles.field}
          value={customName}
          onChangeText={setCustomName}
          placeholder="Sınavının adı (ör. Ehliyet, Sertifika sınavı)"
          placeholderTextColor={COLORS.textDim}
          maxLength={30}
        />
      ) : null}

      <Text style={styles.label}>Sınav tarihin (opsiyonel)</Text>
      <TextInput
        style={styles.field}
        value={dateText}
        onChangeText={setDateText}
        placeholder="YYYY-AA-GG — ör. 2027-06-19"
        placeholderTextColor={COLORS.textDim}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <Text style={styles.hintSmall}>
        Girersen ana ekranda geri sayım gösterilir. Boş bırakabilirsin.
      </Text>

      {/* Secime gore ne degisecegini durustce anlat */}
      <View style={[styles.infoBox, isYksChoice && styles.infoBoxGold]}>
        {isYksChoice ? (
          <>
            <Text style={styles.infoTitle}>YKS — tam sürüm</Text>
            <Text style={styles.infoText}>
              Fotoğraftan yapay zeka ile konu tahmini, 2018-2025 müfredat soru
              dağılımı, deneme net takibi ve ÖSYM verilerine dayalı sıralama
              tahmini açık olacak.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.infoTitle}>{preset.label} — sade sürüm</Text>
            <Text style={styles.infoText}>
              Soru biriktirme, aralıklı tekrar (SM-2), hata etiketleri, zayıflık
              analizi, kütüphane ve arkadaş/oda özellikleri çalışır. Ders ve
              konuyu kendin yazarsın.
              {'\n\n'}
              Müfredat dağılımı, deneme takibi ve yapay zeka tahmini kapalı olur —
              çünkü bunlar YKS'ye özel verilere dayanıyor ve {preset.label} için
              doğru sonuç üretmezler.
            </Text>
          </>
        )}
      </View>

      <Pressable style={styles.startBtn} onPress={start}>
        <Text style={styles.startBtnText}>Başla</Text>
        <MaterialCommunityIcons name="arrow-right" size={18} color="#221a08" />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 22, paddingTop: 60, paddingBottom: 48 },
  flex1: { flex: 1 },
  header: { alignItems: 'center', marginBottom: 30 },
  title: { fontSize: 24, fontWeight: '700', color: COLORS.text, marginTop: 10 },
  subtitle: { fontSize: 13, color: COLORS.textDim, marginTop: 6, textAlign: 'center' },
  question: { fontSize: 17, fontWeight: '600', color: COLORS.text },
  hint: { fontSize: 12, color: COLORS.textDim, marginTop: 4, marginBottom: 14, lineHeight: 17 },
  hintSmall: { fontSize: 11, color: COLORS.textDim, marginTop: 6, lineHeight: 15 },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    padding: 14,
    marginBottom: 8,
  },
  optionOn: { borderColor: COLORS.gold, backgroundColor: COLORS.surface2 },
  optionLabel: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  optionSub: { fontSize: 11, color: COLORS.textDim, marginTop: 2 },
  fullBadge: {
    backgroundColor: COLORS.goldDim,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  fullBadgeText: { fontSize: 9, color: COLORS.gold, fontWeight: '700' },

  label: { fontSize: 12, color: COLORS.textDim, marginTop: 18 },
  field: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.text,
    marginTop: 8,
  },

  infoBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    padding: 14,
    marginTop: 22,
  },
  infoBoxGold: { borderColor: COLORS.gold },
  infoTitle: { fontSize: 13, fontWeight: '700', color: COLORS.gold, marginBottom: 6 },
  infoText: { fontSize: 12, color: COLORS.textDim, lineHeight: 18 },

  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    borderRadius: 11,
    paddingVertical: 15,
    marginTop: 24,
  },
  startBtnText: { fontSize: 15, fontWeight: '700', color: '#221a08' },
});