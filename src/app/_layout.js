import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { COLORS } from '../constants/colors';
import { useProfileStore } from '../store/useProfileStore';

/* KOK LAYOUT
   Sekmeler burada TANIMLANMAZ; onlar src/app/(tabs)/_layout.js icindedir.
   Burada sadece: ilk acilista karsilama ekranina yonlendirme yapilir. */
export default function RootLayout() {
  const init = useProfileStore((s) => s.init);
  const loaded = useProfileStore((s) => s.loaded);
  const onboarded = useProfileStore((s) => s.onboarded);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (!loaded) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!onboarded && !inOnboarding) router.replace('/onboarding');
    else if (onboarded && inOnboarding) router.replace('/');
  }, [loaded, onboarded, segments, router]);

  // Tercih okunana kadar bos lacivert ekran: yanlis sekmelerin
  // bir an gorunup kaybolmasini engeller.
  if (!loaded) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
      </Stack>
    </>
  );
}