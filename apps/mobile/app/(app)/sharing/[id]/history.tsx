import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type CaregiverCheckInDto, type FoodEntryDto } from '../../../../src/api/client';
import { dayLabel, localDateISO, localDayBounds } from '../../../../src/dateUtil';
import { CaregiverFoodEntry } from '../../../../src/ui/CaregiverFoodEntry';
import { VerdictBadge } from '../../../../src/ui/VerdictBadge';

type Tab = 'food' | 'visits';

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export default function CaregiverHistory() {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(initialTab === 'visits' ? 'visits' : 'food');
  const [day, setDay] = useState<Date>(new Date());
  const [pickerOpen, setPickerOpen] = useState(false);

  // sharers diet summary for verdict evaluation on each card
  const now = useQuery({
    queryKey: ['caregiver-now', id],
    queryFn: () => api.getCaregiverNow(id!),
    enabled: !!id,
  });
  const diet = now.data?.diet ?? null;

  const dateKey = localDateISO(day);
  const bounds = useMemo(() => localDayBounds(day), [dateKey]);

  const summary = useQuery({
    queryKey: ['caregiver-summary', id, dateKey],
    queryFn: () => api.caregiverSummary(id!, bounds.from, bounds.to),
    enabled: !!id,
  });

  const food = useQuery({
    queryKey: ['caregiver-food', id, dateKey],
    queryFn: () => api.caregiverFoodEntries(id!, { ...bounds, limit: 500 }),
    enabled: !!id && tab === 'food',
  });

  const visits = useQuery({
    queryKey: ['caregiver-visits', id, dateKey],
    queryFn: () => api.caregiverCheckIns(id!, { ...bounds, limit: 500 }),
    enabled: !!id && tab === 'visits',
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Full history' }} />

      <View style={styles.dateBar}>
        <Pressable onPress={() => setDay((d) => addDays(d, -1))} hitSlop={10} style={styles.arrow}>
          <Text style={styles.arrowText}>‹</Text>
        </Pressable>
        <Pressable onPress={() => setPickerOpen(true)} hitSlop={6} style={styles.dateTap}>
          <Text style={styles.dateLabel}>{dayLabel(day)}</Text>
          <Text style={styles.dateSub}>{dateKey} · tap to change</Text>
        </Pressable>
        <Pressable onPress={() => setDay((d) => addDays(d, 1))} hitSlop={10} style={styles.arrow}>
          <Text style={styles.arrowText}>›</Text>
        </Pressable>
      </View>

      {pickerOpen ? (
        <DateTimePicker
          value={day}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_: DateTimePickerEvent, picked?: Date) => {
            setPickerOpen(false);
            if (picked) setDay(picked);
          }}
        />
      ) : null}

      {summary.data ? (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>
            {dayLabel(day)} · {summary.data.entry_count} entries
          </Text>
          <Text style={styles.summaryRow}>
            {Math.round(summary.data.totals.kcal)} kcal ·{' '}
            {Math.round(summary.data.totals.carbs_g)}g carbs ·{' '}
            {Math.round(summary.data.totals.sugar_g)}g sugar
          </Text>
          <Text style={styles.summaryRow}>
            {Math.round(summary.data.totals.sodium_mg)}mg sodium ·{' '}
            {Math.round(summary.data.totals.fat_g)}g fat ·{' '}
            {Math.round(summary.data.totals.sat_fat_g)}g sat fat ·{' '}
            {Math.round(summary.data.totals.protein_g)}g protein
          </Text>
        </View>
      ) : null}

      <View style={styles.tabBar}>
        <TabBtn label="Food log" active={tab === 'food'} onPress={() => setTab('food')} />
        <TabBtn label="Visits" active={tab === 'visits'} onPress={() => setTab('visits')} />
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {tab === 'food' ? (
          <FoodList items={food.data?.items ?? []} loading={food.isLoading} diet={diet} />
        ) : (
          <VisitList items={visits.data?.items ?? []} loading={visits.isLoading} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function FoodList({
  items,
  loading,
  diet,
}: {
  items: FoodEntryDto[];
  loading: boolean;
  diet: ReturnType<typeof api.getCaregiverNow> extends Promise<infer R>
    ? R extends { diet: infer D }
      ? D
      : null
    : null;
}) {
  if (loading) return <ActivityIndicator style={{ padding: 24 }} />;
  if (items.length === 0) return <Text style={styles.empty}>Nothing logged this day.</Text>;
  return (
    <>
      {items.map((e) => (
        <CaregiverFoodEntry key={e.id} entry={e} dietSummary={diet} />
      ))}
    </>
  );
}

function VisitList({ items, loading }: { items: CaregiverCheckInDto[]; loading: boolean }) {
  if (loading) return <ActivityIndicator style={{ padding: 24 }} />;
  if (items.length === 0) return <Text style={styles.empty}>No check-ins this day.</Text>;
  return (
    <>
      {items.map((v) => (
        <View key={v.id} style={styles.visit}>
          <View style={{ flex: 1 }}>
            <Text style={styles.visitTitle}>{v.venue_name}</Text>
            <Text style={styles.visitMeta}>
              {new Date(v.occurred_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ·{' '}
              {v.venue_kind}
            </Text>
          </View>
          <VerdictBadge level={v.verdict} />
        </View>
      ))}
    </>
  );
}

function TabBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tabBtn, active && styles.tabBtnActive]}>
      <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 8,
    elevation: 1,
  },
  arrow: { width: 44, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 28, color: '#2b6cb0', fontWeight: '600', lineHeight: 30 },
  dateTap: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  dateLabel: { fontSize: 18, fontWeight: '700', color: '#1a202c' },
  dateSub: { fontSize: 11, color: '#718096', marginTop: 2 },
  summary: {
    marginHorizontal: 12,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 10,
    gap: 4,
    elevation: 1,
  },
  summaryTitle: { fontSize: 13, fontWeight: '700', color: '#1a202c' },
  summaryRow: { fontSize: 12, color: '#4a5568' },
  tabBar: {
    flexDirection: 'row',
    margin: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    overflow: 'hidden',
    elevation: 1,
  },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#2b6cb0' },
  tabBtnText: { fontSize: 14, color: '#718096', fontWeight: '500' },
  tabBtnTextActive: { color: '#fff', fontWeight: '700' },
  list: { paddingHorizontal: 12, paddingBottom: 24 },
  empty: {
    textAlign: 'center',
    color: '#718096',
    fontSize: 13,
    padding: 24,
    fontStyle: 'italic',
  },
  visit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
    elevation: 1,
  },
  visitTitle: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  visitMeta: { fontSize: 12, color: '#718096', marginTop: 2 },
});
