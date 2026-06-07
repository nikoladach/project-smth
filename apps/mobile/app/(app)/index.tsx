import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api/client';
import { localDateISO, localDayBounds } from '../../src/dateUtil';
import { useAuth } from '../../src/stores/auth';
import { useDietProfile } from '../../src/stores/diet';
import { Button } from '../../src/ui/Button';
import { ProgressBar } from '../../src/ui/ProgressBar';
import { QuickAddModal } from '../../src/ui/QuickAddModal';

export default function Home() {
  const role = useAuth((s) => s.user?.role);
  if (role === 'admin') return <AdminHome />;
  if (role === 'restaurant') return <RestaurantHome />;
  return <IndividualHome />;
}

function IndividualHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const profile = useDietProfile((s) => s.profile);
  const date = localDateISO();
  const bounds = localDayBounds();

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const summary = useQuery({
    queryKey: ['food-summary', date],
    queryFn: () => api.getDailySummary(bounds),
  });

  const limits = profile?.limits ?? {};
  const totals = summary.data?.totals;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: t('app.title'),
          headerRight: () => (
            <Pressable hitSlop={12} onPress={() => setMenuOpen(true)} style={styles.kebabBtn}>
              <Text style={styles.kebab}>⋮</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.inner}>
        {user ? (
          <Text style={styles.welcome}>{t('home.welcome', { email: user.email })}</Text>
        ) : null}

        <View style={styles.todayCard}>
          <View style={styles.todayCardHeader}>
            <Text style={styles.todayTitle}>{t('today.title')}</Text>
            <Pressable onPress={() => router.push('/(app)/today')} hitSlop={10}>
              <Text style={styles.openTodayLink}>Open →</Text>
            </Pressable>
          </View>
          {totals ? (
            <View style={styles.bars}>
              <ProgressBar label={t('breakdown.kcal')} value={totals.kcal} target={limits.kcal_per_day} />
              <ProgressBar label={t('breakdown.carbs')} value={totals.carbs_g} target={limits.carbs_per_day_g} unit="g" />
              <ProgressBar label={t('breakdown.sugar')} value={totals.sugar_g} target={limits.sugar_per_day_g} unit="g" />
              <ProgressBar label={t('breakdown.sodium')} value={totals.sodium_mg} target={limits.sodium_per_day_mg} unit="mg" />
              <ProgressBar label={t('breakdown.satFat')} value={totals.sat_fat_g} target={limits.sat_fat_per_day_g} unit="g" />
            </View>
          ) : (
            <Text style={styles.placeholder}>{t('common.loading')}</Text>
          )}
          <Text style={styles.entryCount}>
            {summary.data?.entry_count ?? 0} entries today
          </Text>
        </View>

        <View style={styles.actions}>
          <Button label={t('today.addCustom')} onPress={() => setShowQuickAdd(true)} />
          <Button label={t('map.title')} variant="secondary" onPress={() => router.push('/(app)/map')} />
          <Button
            label={t('history.title')}
            variant="secondary"
            onPress={() => router.push('/(app)/history')}
          />
          <Button
            label={t('home.editProfile')}
            variant="secondary"
            onPress={() => router.push('/(app)/profile')}
          />
        </View>
      </ScrollView>

      <QuickAddModal visible={showQuickAdd} onClose={() => setShowQuickAdd(false)} />

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menu} onPress={() => undefined}>
            <MenuItem
              label={t('sharing.title')}
              onPress={() => {
                setMenuOpen(false);
                router.push('/(app)/sharing');
              }}
            />
            <MenuItem
              label={t('settings.title')}
              onPress={() => {
                setMenuOpen(false);
                router.push('/(app)/settings');
              }}
            />
            <View style={styles.menuDivider} />
            <MenuItem
              label={t('common.logout')}
              destructive
              onPress={() => {
                setMenuOpen(false);
                void logout();
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function MenuItem({
  label,
  onPress,
  destructive,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}>
      <Text style={[styles.menuItemText, destructive && styles.menuDestructive]}>{label}</Text>
    </Pressable>
  );
}

function RoleHome({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const logout = useAuth((s) => s.logout);
  const email = useAuth((s) => s.user?.email);
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <Pressable hitSlop={12} onPress={() => setMenuOpen(true)} style={styles.kebabBtn}>
              <Text style={styles.kebab}>⋮</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.inner}>
        <Text style={styles.welcome}>{email}</Text>
        {subtitle ? <Text style={styles.roleSubtitle}>{subtitle}</Text> : null}
        <View style={styles.actions}>{children}</View>
      </ScrollView>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menu} onPress={() => undefined}>
            <MenuItem
              label={t('common.logout')}
              destructive
              onPress={() => {
                setMenuOpen(false);
                void logout();
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function AdminHome() {
  const router = useRouter();
  return (
    <RoleHome title="Admin" subtitle="Manage submissions, accounts, and venues across the system.">
      <Button label="Review conditions & allergens" onPress={() => router.push('/(app)/admin/approvals')} />
      <Button label="Users" variant="secondary" onPress={() => router.push('/(app)/admin/users')} />
      <Button label="All venues" variant="secondary" onPress={() => router.push('/(app)/admin/venues')} />
    </RoleHome>
  );
}

function RestaurantHome() {
  const router = useRouter();
  return (
    <RoleHome title="My restaurant" subtitle="Add your locations and the food you serve there.">
      <Button label="My venues & menus" onPress={() => router.push('/(app)/restaurant/venues')} />
    </RoleHome>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  inner: { padding: 16, gap: 16 },
  welcome: { fontSize: 14, color: '#4a5568', fontWeight: '500' },
  roleSubtitle: { fontSize: 13, color: '#718096', marginTop: -8 },
  kebabBtn: { paddingHorizontal: 12 },
  kebab: { fontSize: 28, color: '#1a202c', lineHeight: 30 },
  todayCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    gap: 10,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  todayCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  todayTitle: { fontSize: 18, fontWeight: '700', color: '#1a202c' },
  openTodayLink: { fontSize: 14, color: '#2b6cb0', fontWeight: '600' },
  bars: { gap: 8 },
  placeholder: { fontSize: 14, color: '#a0aec0' },
  entryCount: { fontSize: 12, color: '#718096', marginTop: 4 },
  actions: { gap: 12 },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.25)',
    paddingTop: 56,
    paddingHorizontal: 12,
    alignItems: 'flex-end',
  },
  menu: {
    backgroundColor: '#fff',
    borderRadius: 12,
    minWidth: 200,
    paddingVertical: 6,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  menuItem: { paddingVertical: 12, paddingHorizontal: 16 },
  menuPressed: { backgroundColor: '#edf2f7' },
  menuItemText: { fontSize: 15, color: '#1a202c' },
  menuDestructive: { color: '#c53030' },
  menuDivider: { height: 1, backgroundColor: '#edf2f7', marginVertical: 4 },
});
