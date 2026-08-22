import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';
import { getActiveApiBase } from '../api/client';
import * as api from '../api/socialService';
import { COLORS } from '../constants/colors';
import { TIER_CONFIG } from '../constants/config';
import { useQuestionStore } from '../store/useQuestionStore';
import { useSocialStore } from '../store/useSocialStore';
import { todayStr } from '../utils/dateUtils';

const MODES = [
  { id: 'lider', label: 'Sıralama', icon: 'trophy-outline' },
  { id: 'paylas', label: 'Paylaş', icon: 'share-variant-outline' },
  { id: 'oda', label: 'Odalar', icon: 'account-group-outline' },
];

const MEDALS = ['🥇', '🥈', '🥉'];

/* ---------------- ortak parcalar ---------------- */

function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function ErrorNote({ show }) {
  if (!show) return null;
  return (
    <View style={styles.errCard}>
      <MaterialCommunityIcons name="server-off" size={15} color={COLORS.red} />
      <Text style={styles.errText}>
        Sunucuya ulaşılamadı. Denenen adres: {getActiveApiBase()}
      </Text>
    </View>
  );
}

/* ---------------- 1) LIDER TABLOSU ---------------- */

function Lider({ myStats }) {
  const { myCode, displayName, friends, removeFriend, addFriend } = useSocialStore();
  const [entries, setEntries] = useState([]);
  const [missing, setMissing] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      await api.syncProfile({ code: myCode, displayName, ...myStats });
      const codes = [myCode, ...friends];
      const res = await api.fetchLeaderboard(codes);
      setEntries(res.entries || []);
      setMissing(res.missing || []);
    } catch (e) {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [myCode, displayName, friends, myStats]);

  useEffect(() => {
    if (myCode) load();
  }, [myCode, friends.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const onAdd = async () => {
    const res = await addFriend(input);
    if (!res.ok) {
      Alert.alert('Eklenemedi', res.msg);
      return;
    }
    setInput('');
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={COLORS.gold} />}
    >
      <Card>
        <Text style={styles.cardTitle}>Arkadaş ekle</Text>
        <Text style={styles.cardSub}>
          Arkadaşının kodunu gir; seri rekabetinde yan yana görünün.
        </Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.field, styles.flex1]}
            value={input}
            onChangeText={(t) => setInput(t.toUpperCase())}
            placeholder="ör. K7M2QP"
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="characters"
            maxLength={8}
          />
          <Pressable style={styles.smallBtn} onPress={onAdd}>
            <Text style={styles.smallBtnText}>Ekle</Text>
          </Pressable>
        </View>
      </Card>

      <ErrorNote show={failed} />

      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Seri sıralaması</Text>
          {loading ? <ActivityIndicator size="small" color={COLORS.gold} /> : null}
        </View>
        <Text style={styles.cardSub}>
          Sıra: günlük seri → rekor → öğrenilen soru. Aşağı çekerek yenile.
        </Text>

        {entries.length === 0 && !loading ? (
          <Text style={styles.emptyInline}>
            Henüz veri yok. Arkadaş ekle veya bir tekrar yaparak serini başlat.
          </Text>
        ) : null}

        {entries.map((e) => {
          const isMe = e.code === myCode;
          return (
            <View key={e.code} style={[styles.lbRow, isMe && styles.lbRowMe]}>
              <Text style={styles.lbRank}>
                {e.rank <= 3 ? MEDALS[e.rank - 1] : `${e.rank}.`}
              </Text>
              <View style={styles.flex1}>
                <Text style={[styles.lbName, isMe && { color: COLORS.gold }]} numberOfLines={1}>
                  {e.displayName}
                  {isMe ? ' (sen)' : ''}
                </Text>
                <Text style={styles.lbMeta}>
                  rekor {e.streakLongest} · bugün {e.reviewsToday} tekrar · {e.masteredCount}{' '}
                  öğrenildi
                </Text>
              </View>
              <View style={styles.streakBox}>
                <MaterialCommunityIcons name="fire" size={13} color={COLORS.gold} />
                <Text style={styles.streakNum}>{e.streakCurrent}</Text>
              </View>
              {!isMe ? (
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    Alert.alert('Arkadaşı çıkar', `${e.displayName} listenden çıkarılsın mı?`, [
                      { text: 'Vazgeç', style: 'cancel' },
                      { text: 'Çıkar', style: 'destructive', onPress: () => removeFriend(e.code) },
                    ])
                  }
                >
                  <MaterialCommunityIcons name="close" size={15} color={COLORS.textDim} />
                </Pressable>
              ) : null}
            </View>
          );
        })}

        {missing.length > 0 ? (
          <Text style={styles.missingNote}>
            Bulunamadı: {missing.join(', ')} — bu arkadaşların uygulamayı bir kez açıp tekrar
            yapması gerekiyor.
          </Text>
        ) : null}
      </Card>
    </ScrollView>
  );
}

/* ---------------- 2) KUMBARA PAYLASIMI ---------------- */

function Paylas() {
  const questions = useQuestionStore((s) => s.questions);
  const {
    myCode, displayName, setDisplayName, shareIncludePhotos, setShareIncludePhotos,
    published, setPublished, blockCode, blockedCodes,
  } = useSocialStore();

  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [friendCode, setFriendCode] = useState('');
  const [friendData, setFriendData] = useState(null);
  const [nameDraft, setNameDraft] = useState(displayName);

  useEffect(() => setNameDraft(displayName), [displayName]);

  const doPublish = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await setDisplayName(nameDraft);
      const items = questions.map((q) => ({
        examType: q.examType,
        subject: q.subject,
        topic: q.topic,
        tier: q.tier,
        mastered: !!q.mastered,
        photo: shareIncludePhotos ? q.photo : null,
      }));
      await api.publishKumbara({
        code: myCode, displayName: nameDraft, includePhotos: shareIncludePhotos, items,
      });
      await setPublished(true);
      Alert.alert('Paylaşıldı', `Kodun: ${myCode}\nBu kodu bilen herkes kumbaranı görebilir.`);
    } catch (e) {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const doUnpublish = async () => {
    setBusy(true);
    try {
      await api.unpublishKumbara(myCode);
      await setPublished(false);
      Alert.alert('Durduruldu', 'Kodunla artık kimse kumbaranı göremez.');
    } catch (e) {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const doFetch = async () => {
    const code = friendCode.trim().toUpperCase();
    if (blockedCodes.includes(code)) {
      Alert.alert('Engellenmiş', 'Bu kodu daha önce engelledin.');
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      setFriendData(await api.fetchKumbara(code));
    } catch (e) {
      Alert.alert('Bulunamadı', 'Bu kodla paylaşılan bir kumbara yok.');
    } finally {
      setBusy(false);
    }
  };

  const doReport = () => {
    Alert.alert('Şikayet et', 'Bu paylaşımda uygunsuz içerik mi var?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Şikayet et ve engelle',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.reportKumbara(friendData.code, 'uygunsuz_icerik', null);
          } catch (e) { /* sikayet gonderilemese de engelle */ }
          await blockCode(friendData.code);
          setFriendData(null);
          Alert.alert('İletildi', 'Şikayetin gönderildi ve bu kod cihazında engellendi.');
        },
      },
    ]);
  };

  const doDeleteAccount = () => {
    Alert.alert(
      'Sunucudaki verilerimi sil',
      'Takma adın, seri istatistiklerin, paylaştığın kumbara ve oda üyeliklerin sunucudan kalıcı olarak silinecek.\n\nTelefonundaki sorular, denemeler ve tekrar geçmişin ETKİLENMEZ.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kalıcı olarak sil',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await api.deleteAccount(myCode);
              await setPublished(false);
              Alert.alert('Silindi', 'Sunucudaki tüm verilerin kaldırıldı.');
            } catch (e) {
              setFailed(true);
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={styles.cardTitle}>Senin kodun</Text>
        <View style={styles.codeBox}>
          <Text style={styles.codeText}>{myCode || '------'}</Text>
        </View>
        <Text style={styles.label}>Görünecek adın</Text>
        <TextInput
          style={styles.field}
          value={nameDraft}
          onChangeText={setNameDraft}
          onBlur={() => setDisplayName(nameDraft)}
          placeholder="ör. Karhan"
          placeholderTextColor={COLORS.textDim}
          maxLength={24}
        />
      </Card>

      <Card style={{ borderColor: COLORS.bronze }}>
        <View style={styles.rowGap}>
          <MaterialCommunityIcons name="shield-alert-outline" size={15} color={COLORS.bronze} />
          <Text style={[styles.cardTitle, { color: COLORS.bronze }]}>Paylaşmadan önce oku</Text>
        </View>
        <Text style={styles.cardSub}>
          Paylaşırsan ders, konu, seviye ve öğrenme durumun kodunu bilen HERKESE görünür. Kimlik
          doğrulaması yoktur. İstediğin an durdurabilirsin.
        </Text>
        <View style={styles.switchRow}>
          <View style={styles.flex1}>
            <Text style={styles.switchLabel}>Soru fotoğraflarımı da paylaş</Text>
            <Text style={styles.switchSub}>
              Kapalı tutman önerilir. Fotoğrafta kişisel bilgi olabilir.
            </Text>
          </View>
          <Switch
            value={shareIncludePhotos}
            onValueChange={setShareIncludePhotos}
            trackColor={{ false: COLORS.surface2, true: COLORS.goldDim }}
            thumbColor={shareIncludePhotos ? COLORS.gold : COLORS.textDim}
          />
        </View>
      </Card>

      <ErrorNote show={failed} />

      <Pressable style={[styles.primaryBtn, busy && styles.disabled]} onPress={doPublish}>
        <MaterialCommunityIcons name="upload" size={17} color="#221a08" />
        <Text style={styles.primaryBtnText}>
          {published ? 'Paylaşımı Güncelle' : 'Kumbaramı Paylaş'}
        </Text>
      </Pressable>

      {published ? (
        <Pressable style={styles.dangerGhost} onPress={doUnpublish}>
          <MaterialCommunityIcons name="eye-off-outline" size={15} color={COLORS.red} />
          <Text style={styles.dangerGhostText}>Paylaşımı durdur</Text>
        </Pressable>
      ) : null}

      <Card style={{ marginTop: 16 }}>
        <Text style={styles.cardTitle}>Arkadaşının kumbarasına bak</Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.field, styles.flex1]}
            value={friendCode}
            onChangeText={(t) => setFriendCode(t.toUpperCase())}
            placeholder="Arkadaş kodu"
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="characters"
            maxLength={8}
          />
          <Pressable style={styles.smallBtn} onPress={doFetch}>
            <Text style={styles.smallBtnText}>Görüntüle</Text>
          </Pressable>
        </View>
      </Card>

      <Pressable style={styles.dangerGhost} onPress={doDeleteAccount}>
        <MaterialCommunityIcons name="database-remove-outline" size={15} color={COLORS.red} />
        <Text style={styles.dangerGhostText}>Sunucudaki verilerimi kalıcı olarak sil</Text>
      </Pressable>

      {friendData ? (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>
              {friendData.displayName || friendData.code} kumbarası
            </Text>
            <Pressable hitSlop={8} onPress={() => setFriendData(null)}>
              <MaterialCommunityIcons name="close" size={17} color={COLORS.textDim} />
            </Pressable>
          </View>
          <Text style={styles.cardSub}>
            {friendData.total} soru · {friendData.mastered} öğrenilmiş
          </Text>
          {friendData.items.slice(0, 40).map((it, idx) => (
            <View key={`${it.topic}-${idx}`} style={styles.itemRow}>
              <View style={styles.flex1}>
                <Text style={styles.itemTopic} numberOfLines={1}>{it.topic}</Text>
                <Text style={styles.itemMeta}>{it.examType} · {it.subject}</Text>
              </View>
              {it.mastered ? (
                <Text style={[styles.itemBadge, { color: COLORS.mint }]}>Öğrenildi</Text>
              ) : (
                <Text style={[styles.itemBadge, { color: COLORS[TIER_CONFIG[it.tier].colorKey] }]}>
                  {TIER_CONFIG[it.tier].label.replace(' Tekrar', '')}
                </Text>
              )}
            </View>
          ))}
          <Pressable style={styles.dangerGhost} onPress={doReport}>
            <MaterialCommunityIcons name="flag-outline" size={15} color={COLORS.red} />
            <Text style={styles.dangerGhostText}>Bu paylaşımı şikayet et</Text>
          </Pressable>
        </Card>
      ) : null}
    </ScrollView>
  );
}

/* ---------------- 3) CALISMA ODALARI ---------------- */

function Odalar({ myStats }) {
  const { myCode, displayName, rooms, addRoom, removeRoom } = useSocialStore();
  const [roomName, setRoomName] = useState('');
  const [goal, setGoal] = useState('20');
  const [joinCode, setJoinCode] = useState('');
  const [details, setDetails] = useState({});
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    if (!rooms.length) return;
    setLoading(true);
    setFailed(false);
    try {
      await api.syncProfile({ code: myCode, displayName, ...myStats });
      const out = {};
      for (const r of rooms) {
        try {
          // eslint-disable-next-line no-await-in-loop
          out[r.roomCode] = await api.fetchRoom(r.roomCode);
        } catch (e) { /* tek oda hatasi digerlerini engellemesin */ }
      }
      setDetails(out);
    } catch (e) {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [rooms, myCode, displayName, myStats]);

  useEffect(() => {
    refresh();
  }, [rooms.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const doCreate = async () => {
    if (!roomName.trim()) {
      Alert.alert('Ad gerekli', 'Odana bir isim ver.');
      return;
    }
    try {
      await api.syncProfile({ code: myCode, displayName, ...myStats });
      const res = await api.createRoom(roomName.trim(), myCode, parseInt(goal, 10) || 20);
      await addRoom({ roomCode: res.roomCode, name: roomName.trim() });
      setRoomName('');
      Alert.alert('Oda kuruldu', `Kod: ${res.roomCode}\nArkadaşlarına bu kodu gönder.`);
    } catch (e) {
      setFailed(true);
    }
  };

  const doJoin = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    try {
      await api.syncProfile({ code: myCode, displayName, ...myStats });
      const res = await api.joinRoom(code, myCode, displayName);
      await addRoom({ roomCode: res.roomCode, name: res.name });
      setJoinCode('');
    } catch (e) {
      Alert.alert('Katılınamadı', 'Bu kodla bir oda bulunamadı.');
    }
  };

  const doLeave = (roomCode) => {
    Alert.alert('Odadan ayrıl', 'Bu odadan çıkmak istediğine emin misin?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Ayrıl',
        style: 'destructive',
        onPress: async () => {
          try { await api.leaveRoom(roomCode, myCode); } catch (e) { /* yoksay */ }
          await removeRoom(roomCode);
        },
      },
    ]);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={COLORS.gold} />}
    >
      <Card>
        <Text style={styles.cardTitle}>Yeni oda kur</Text>
        <Text style={styles.cardSub}>
          Arkadaşlarınla ortak günlük hedef koy, kim ne kadar tekrar yaptı görün.
        </Text>
        <TextInput
          style={styles.field}
          value={roomName}
          onChangeText={setRoomName}
          placeholder="ör. YKS 2027 Sabah Ekibi"
          placeholderTextColor={COLORS.textDim}
          maxLength={30}
        />
        <Text style={styles.label}>Günlük ortak hedef (tekrar sayısı)</Text>
        <TextInput
          style={styles.field}
          value={goal}
          onChangeText={setGoal}
          keyboardType="numeric"
          placeholder="20"
          placeholderTextColor={COLORS.textDim}
        />
        <Pressable style={styles.primaryBtn} onPress={doCreate}>
          <MaterialCommunityIcons name="plus" size={17} color="#221a08" />
          <Text style={styles.primaryBtnText}>Odayı Kur</Text>
        </Pressable>
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Odaya katıl</Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.field, styles.flex1]}
            value={joinCode}
            onChangeText={(t) => setJoinCode(t.toUpperCase())}
            placeholder="Oda kodu"
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="characters"
            maxLength={8}
          />
          <Pressable style={styles.smallBtn} onPress={doJoin}>
            <Text style={styles.smallBtnText}>Katıl</Text>
          </Pressable>
        </View>
      </Card>

      <ErrorNote show={failed} />

      {rooms.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="account-group-outline" size={30} color={COLORS.textDim} />
          <Text style={styles.emptyText}>
            Henüz bir odada değilsin.{'\n'}Oda kur ya da arkadaşının kodunu gir.
          </Text>
        </View>
      ) : null}

      {rooms.map((r) => {
        const d = details[r.roomCode];
        const pct = d && d.goal ? Math.min(1, d.todayTotal / d.goal) : 0;
        return (
          <Card key={r.roomCode}>
            <View style={styles.rowBetween}>
              <View style={styles.flex1}>
                <Text style={styles.cardTitle}>{d ? d.name : r.name}</Text>
                <Text style={styles.cardSub}>Kod: {r.roomCode}</Text>
              </View>
              <Pressable hitSlop={8} onPress={() => doLeave(r.roomCode)}>
                <MaterialCommunityIcons name="exit-to-app" size={17} color={COLORS.textDim} />
              </Pressable>
            </View>

            {d ? (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.goalText}>
                    Bugün {d.todayTotal} / {d.goal} tekrar
                  </Text>
                  <Text style={styles.goalPct}>%{Math.round(pct * 100)}</Text>
                </View>
                <View style={styles.progressBg}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.max(2, pct * 100)}%` },
                      pct >= 1 && { backgroundColor: COLORS.mint },
                    ]}
                  />
                </View>
                {pct >= 1 ? (
                  <Text style={styles.goalDone}>🎉 Oda bugünkü hedefi tamamladı!</Text>
                ) : null}

                {d.members.map((m) => (
                  <View key={m.code} style={styles.memberRow}>
                    <Text style={styles.lbRank}>
                      {m.rank <= 3 ? MEDALS[m.rank - 1] : `${m.rank}.`}
                    </Text>
                    <Text
                      style={[styles.flex1, styles.lbName, m.code === myCode && { color: COLORS.gold }]}
                      numberOfLines={1}
                    >
                      {m.displayName}
                      {m.code === myCode ? ' (sen)' : ''}
                    </Text>
                    <Text style={styles.memberToday}>{m.reviewsToday} tekrar</Text>
                    <View style={styles.streakBox}>
                      <MaterialCommunityIcons name="fire" size={12} color={COLORS.gold} />
                      <Text style={styles.streakNum}>{m.streakCurrent}</Text>
                    </View>
                  </View>
                ))}
              </>
            ) : (
              <Text style={styles.emptyInline}>Yükleniyor… (aşağı çekerek yenile)</Text>
            )}
          </Card>
        );
      })}
    </ScrollView>
  );
}

/* ---------------- ANA EKRAN ---------------- */

export default function SocialScreen() {
  const initSocial = useSocialStore((s) => s.init);
  const loadedSocial = useSocialStore((s) => s.loaded);
  const initQuestions = useQuestionStore((s) => s.init);
  const questions = useQuestionStore((s) => s.questions);
  const streakData = useQuestionStore((s) => s.streakData);
  const [mode, setMode] = useState('lider');

  useEffect(() => {
    initSocial();
    initQuestions();
  }, [initSocial, initQuestions]);

  const myStats = useMemo(() => {
    const today = todayStr();
    return {
      streakCurrent: streakData?.current || 0,
      streakLongest: streakData?.longest || 0,
      streakLastDate: streakData?.lastDate || null,
      totalQuestions: questions.length,
      masteredCount: questions.filter((q) => q.mastered).length,
      reviewsToday: questions.filter((q) => q.lastReviewedAt === today).length,
    };
  }, [questions, streakData]);

  if (!loadedSocial) return <View style={styles.screen} />;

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
      {mode === 'lider' ? (
        <Lider myStats={myStats} />
      ) : mode === 'paylas' ? (
        <Paylas />
      ) : (
        <Odalar myStats={myStats} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 48 },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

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
  cardTitle: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  cardSub: { fontSize: 11, color: COLORS.textDim, lineHeight: 16, marginTop: 3 },
  label: { fontSize: 12, color: COLORS.textDim, marginTop: 12, marginBottom: 5 },

  field: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.text,
    marginTop: 8,
  },
  smallBtn: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 8,
  },
  smallBtnText: { fontSize: 12, color: COLORS.text, fontWeight: '600' },

  codeBox: {
    backgroundColor: COLORS.surface2,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  codeText: { fontSize: 22, fontWeight: '700', color: COLORS.gold, letterSpacing: 4 },

  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  switchLabel: { fontSize: 12, color: COLORS.text, fontWeight: '500' },
  switchSub: { fontSize: 10, color: COLORS.textDim, marginTop: 2 },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingVertical: 13,
    marginTop: 12,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700', color: '#221a08' },
  disabled: { opacity: 0.5 },
  dangerGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    marginTop: 8,
  },
  dangerGhostText: { fontSize: 12, color: COLORS.red, fontWeight: '500' },

  errCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.red,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errText: { fontSize: 11, color: COLORS.textDim, flex: 1, lineHeight: 15 },

  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  lbRowMe: { backgroundColor: COLORS.surface2, borderRadius: 8, paddingHorizontal: 6 },
  lbRank: { fontSize: 13, color: COLORS.textDim, width: 26 },
  lbName: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  lbMeta: { fontSize: 10, color: COLORS.textDim, marginTop: 2 },
  streakBox: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  streakNum: { fontSize: 14, fontWeight: '700', color: COLORS.gold },
  missingNote: { fontSize: 10, color: COLORS.textDim, marginTop: 10, lineHeight: 14 },
  emptyInline: { fontSize: 12, color: COLORS.textDim, marginTop: 10, lineHeight: 17 },

  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  itemTopic: { fontSize: 12, color: COLORS.text },
  itemMeta: { fontSize: 10, color: COLORS.textDim, marginTop: 1 },
  itemBadge: { fontSize: 10, fontWeight: '600' },

  goalText: { fontSize: 12, color: COLORS.text, marginTop: 12 },
  goalPct: { fontSize: 12, color: COLORS.gold, fontWeight: '700', marginTop: 12 },
  progressBg: {
    height: 9,
    backgroundColor: COLORS.surface2,
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: { height: 9, backgroundColor: COLORS.gold, borderRadius: 5 },
  goalDone: { fontSize: 11, color: COLORS.mint, fontWeight: '600', marginTop: 6 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 4,
  },
  memberToday: { fontSize: 11, color: COLORS.textDim },

  empty: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  emptyText: { fontSize: 13, color: COLORS.textDim, textAlign: 'center', lineHeight: 19 },
});