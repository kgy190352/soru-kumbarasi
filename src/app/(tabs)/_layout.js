import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useNotifications } from '../../hooks/useNotifications';
import { useProfileStore } from '../../store/useProfileStore';

function tabIcon(name) {
  return ({ color, size }) => (
    <MaterialCommunityIcons name={name} size={size} color={color} />
  );
}

export default function TabsLayout() {
  useNotifications();
  const mode = useProfileStore((s) => s.mode);
  const isYks = mode === 'YKS';

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.surface,
          borderBottomWidth: 1,
          borderBottomColor: COLORS.border,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: { fontWeight: '600', fontSize: 18 },
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: COLORS.gold,
        tabBarInactiveTintColor: COLORS.textDim,
        tabBarLabelStyle: { fontSize: 9, fontWeight: '500' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Bugün',
          headerTitle: 'Soru Kumbarası',
          tabBarIcon: tabIcon('piggy-bank'),
        }}
      />
      <Tabs.Screen
        name="ekle"
        options={{
          title: 'Ekle',
          headerTitle: 'Soru Ekle',
          tabBarIcon: tabIcon('camera-plus'),
        }}
      />
      {/* Deneme takibi ve siralama tahmini YKS'ye ozgu verilere dayanir.
          href: null -> sekme tamamen gizlenir ve rotaya erisilemez. */}
      <Tabs.Screen
        name="deneme"
        options={{
          title: 'Deneme',
          headerTitle: 'Deneme Takibi',
          tabBarIcon: tabIcon('clipboard-list-outline'),
          href: isYks ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="konular"
        options={{
          title: 'Konular',
          headerTitle: isYks ? 'Konu Analizi' : 'Zayıflık Analizi',
          tabBarIcon: tabIcon('chart-bar'),
        }}
      />
      <Tabs.Screen
        name="arkadaslar"
        options={{
          title: 'Arkadaşlar',
          headerTitle: 'Arkadaşlar & Odalar',
          tabBarIcon: tabIcon('account-group'),
        }}
      />
      <Tabs.Screen
        name="kutuphane"
        options={{
          title: 'Kütüphane',
          headerTitle: 'Kütüphane',
          tabBarIcon: tabIcon('bookshelf'),
        }}
      />
    </Tabs>
  );
}