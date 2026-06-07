import type { DietProfile } from '@app/shared';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type FoodEntryDto, type Meal } from '../../src/api/client';
import { dayLabel, localDateISO, localDayBounds } from '../../src/dateUtil';
import { useDietProfile } from '../../src/stores/diet';
import { Button } from '../../src/ui/Button';
import { ProgressBar } from '../../src/ui/ProgressBar';
import { QuickAddModal } from '../../src/ui/QuickAddModal';

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

export default function Today() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const profile = useDietProfile((s) => s.profile);

  // the screen acts as a day browser, default is today
  // arrows step by one day and tapping the header opens a native calendar
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [pickerOpen, setPickerOpen] = useState(false);

  const dateKey = localDateISO(selectedDate);
  const bounds = useMemo(() => localDayBounds(selectedDate), [dateKey]);

  const summary = useQuery({
    queryKey: ['food-summary', dateKey],
    queryFn: () => api.getDailySummary(bounds),
  });
  const entries = useQuery({
    queryKey: ['food-entries', dateKey],
    queryFn: () => api.listFoodEntries(bounds),
  });

  const [showAdd, setShowAdd] = useState(false);

  const del = useMutation({
    mutationFn: (id: string) => api.deleteFoodEntry(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['food-summary', dateKey] });
      void queryClient.invalidateQueries({ queryKey: ['food-entries', dateKey] });
    },
  });

  function confirmDelete(id: string) {
    Alert.alert(t('today.deleteConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('today.delete'), style: 'destructive', onPress: () => del.mutate(id) },
    ]);
  }

  function onPickerChange(_: DateTimePickerEvent, date?: Date) {
    setPickerOpen(false);
    if (date) setSelectedDate(date);
  }

  const grouped = groupByMeal(entries.data?.items ?? []);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: dayLabel(selectedDate) }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <View style={styles.dateBar}>
          <Pressable
            onPress={() => setSelectedDate((d) => addDays(d, -1))}
            hitSlop={12}
            style={styles.arrowBtn}
          >
            <Text style={styles.arrow}>‹</Text>
          </Pressable>
          <Pressable
            style={styles.dateTapTarget}
            onPress={() => setPickerOpen(true)}
            hitSlop={8}
          >
            <Text style={styles.dateLabel}>{dayLabel(selectedDate)}</Text>
            <Text style={styles.dateSub}>{dateKey} · tap to change</Text>
          </Pressable>
          <Pressable
            onPress={() => setSelectedDate((d) => addDays(d, 1))}
            hitSlop={12}
            style={styles.arrowBtn}
          >
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        </View>

        {pickerOpen ? (
          <DateTimePicker
            value={selectedDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={onPickerChange}
          />
        ) : null}

        {summary.data ? <DailyTotals summary={summary.data} profile={profile} /> : null}

        {summary.isLoading || entries.isLoading ? <ActivityIndicator /> : null}

        {(entries.data?.items.length ?? 0) === 0 ? (
          <Text style={styles.empty}>{t('today.empty')}</Text>
        ) : (
          MEALS.map((m) =>
            grouped[m]?.length ? (
              <View key={m} style={styles.mealSection}>
                <Text style={styles.mealHeader}>{t(`today.${m}`)}</Text>
                {grouped[m].map((entry) => (
                  <EntryCard key={entry.id} entry={entry} onDelete={() => confirmDelete(entry.id)} />
                ))}
              </View>
            ) : null,
          )
        )}

        <Button label={t('today.addCustom')} onPress={() => setShowAdd(true)} />
      </ScrollView>

      <QuickAddModal
        visible={showAdd}
        defaultDate={selectedDate}
        onClose={() => setShowAdd(false)}
      />
    </SafeAreaView>
  );
}

function groupByMeal(items: FoodEntryDto[]): Record<Meal, FoodEntryDto[]> {
  const out: Record<Meal, FoodEntryDto[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
  for (const it of items) out[it.meal].push(it);
  return out;
}

function DailyTotals({
  summary,
  profile,
}: {
  summary: {
    totals: {
      kcal: number;
      carbs_g: number;
      sugar_g: number;
      sodium_mg: number;
      fat_g: number;
      sat_fat_g: number;
      protein_g: number;
    };
  };
  profile: DietProfile | null;
}) {
  const { t } = useTranslation();
  const limits = profile?.limits ?? {};
  const anyTarget =
    limits.carbs_per_day_g !== undefined ||
    limits.sugar_per_day_g !== undefined ||
    limits.sodium_per_day_mg !== undefined ||
    limits.kcal_per_day !== undefined ||
    limits.sat_fat_per_day_g !== undefined;
  return (
    <View style={styles.totals}>
      <Text style={styles.totalsTitle}>{t('today.dailyProgress')}</Text>
      <ProgressBar label={t('breakdown.kcal')} value={summary.totals.kcal} target={limits.kcal_per_day} />
      <ProgressBar label={t('breakdown.carbs')} value={summary.totals.carbs_g} target={limits.carbs_per_day_g} unit="g" />
      <ProgressBar label={t('breakdown.sugar')} value={summary.totals.sugar_g} target={limits.sugar_per_day_g} unit="g" />
      <ProgressBar label={t('breakdown.sodium')} value={summary.totals.sodium_mg} target={limits.sodium_per_day_mg} unit="mg" />
      <ProgressBar label={t('breakdown.satFat')} value={summary.totals.sat_fat_g} target={limits.sat_fat_per_day_g} unit="g" />
      <ProgressBar label={t('breakdown.fat')} value={summary.totals.fat_g} target={limits.fat_per_day_g} unit="g" />
      <ProgressBar label={t('breakdown.protein')} value={summary.totals.protein_g} target={limits.protein_per_day_g} unit="g" />
      {!anyTarget ? <Text style={styles.hint}>{t('today.setLimitsHint')}</Text> : null}
    </View>
  );
}

function EntryCard({ entry, onDelete }: { entry: FoodEntryDto; onDelete: () => void }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const totalKcal = entry.kcal !== null ? Math.round(entry.kcal * entry.servings) : null;

  return (
    <Pressable onPress={() => setExpanded((e) => !e)} style={styles.entry}>
      <View style={styles.entryRow}>
        <View style={styles.entryText}>
          <Text style={styles.entryName}>
            {entry.servings !== 1 ? `${entry.servings}× ` : ''}
            {entry.name}
          </Text>
          <Text style={styles.entryMeta}>
            {entry.venue_name ? `${entry.venue_name} · ` : ''}
            {totalKcal !== null ? `${totalKcal} kcal` : '—'}
          </Text>
        </View>
        <Pressable
          hitSlop={10}
          onPress={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <Text style={styles.entryDel}>×</Text>
        </Pressable>
      </View>

      {expanded ? (
        <View style={styles.expanded}>
          {entry.image_url ? (
            <Image source={{ uri: entry.image_url }} style={styles.image} resizeMode="cover" />
          ) : null}
          <MacroRows entry={entry} />
          {entry.venue_id ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                router.push({
                  pathname: '/(app)/venues/[id]',
                  params: { id: entry.venue_id! },
                });
              }}
              style={styles.viewVenueRow}
            >
              <Text style={styles.viewVenueText}>View at {entry.venue_name ?? 'venue'} →</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function MacroRows({ entry }: { entry: FoodEntryDto }) {
  const fields: Array<{ key: keyof FoodEntryDto; label: string; unit: string }> = [
    { key: 'kcal', label: 'Calories', unit: '' },
    { key: 'carbs_g', label: 'Carbs', unit: 'g' },
    { key: 'sugar_g', label: 'Sugar', unit: 'g' },
    { key: 'sodium_mg', label: 'Sodium', unit: 'mg' },
    { key: 'fat_g', label: 'Fat', unit: 'g' },
    { key: 'sat_fat_g', label: 'Sat fat', unit: 'g' },
    { key: 'protein_g', label: 'Protein', unit: 'g' },
  ];
  const present = fields.filter((f) => (entry[f.key] as number | null) !== null);
  if (present.length === 0) return <Text style={styles.empty}>No macros recorded</Text>;
  const s = entry.servings;
  return (
    <View style={styles.macros}>
      <View style={styles.macrosHeader}>
        <Text style={styles.macroColLabel} />
        <Text style={styles.macroColHead}>Per serving</Text>
        <Text style={styles.macroColHead}>×{s}</Text>
      </View>
      {present.map((f) => {
        const per = entry[f.key] as number;
        const total = per * s;
        return (
          <View key={String(f.key)} style={styles.macroRow}>
            <Text style={styles.macroColLabel}>{f.label}</Text>
            <Text style={styles.macroCol}>{round1(per)}{f.unit ? ' ' + f.unit : ''}</Text>
            <Text style={[styles.macroCol, styles.macroTotal]}>
              {round1(total)}{f.unit ? ' ' + f.unit : ''}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function round1(n: number): string {
  return String(Math.round(n * 10) / 10);
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  inner: { padding: 16, gap: 16 },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 8,
    elevation: 1,
  },
  arrowBtn: { width: 44, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 28, color: '#2b6cb0', fontWeight: '600', lineHeight: 30 },
  dateTapTarget: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  dateLabel: { fontSize: 18, fontWeight: '700', color: '#1a202c' },
  dateSub: { fontSize: 11, color: '#718096', marginTop: 2 },
  totals: { backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 8, elevation: 1 },
  totalsTitle: { fontSize: 14, fontWeight: '700', color: '#1a202c', marginBottom: 4 },
  hint: { fontSize: 12, color: '#718096', marginTop: 4 },
  empty: { fontSize: 14, color: '#718096', fontStyle: 'italic', textAlign: 'center', marginTop: 24 },
  mealSection: { gap: 8 },
  mealHeader: { fontSize: 14, fontWeight: '700', color: '#1a202c', textTransform: 'uppercase', letterSpacing: 1 },
  entry: { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 12, elevation: 1 },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryText: { flex: 1, gap: 2 },
  entryName: { fontSize: 15, fontWeight: '600', color: '#1a202c' },
  entryMeta: { fontSize: 12, color: '#718096' },
  entryDel: { fontSize: 28, color: '#cbd5e0', paddingHorizontal: 6 },
  expanded: { gap: 10, paddingTop: 4 },
  image: { width: '100%', height: 140, borderRadius: 8, backgroundColor: '#edf2f7' },
  macros: {
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#edf2f7',
    gap: 2,
  },
  macrosHeader: { flexDirection: 'row', paddingBottom: 4 },
  macroRow: { flexDirection: 'row', paddingVertical: 2 },
  macroColLabel: { flex: 1.4, fontSize: 12, color: '#4a5568' },
  macroColHead: {
    flex: 1,
    fontSize: 10,
    color: '#718096',
    textAlign: 'right',
    textTransform: 'uppercase',
  },
  macroCol: { flex: 1, fontSize: 12, color: '#1a202c', textAlign: 'right' },
  macroTotal: { fontWeight: '700' },
  viewVenueRow: { paddingTop: 4 },
  viewVenueText: { fontSize: 13, color: '#2b6cb0', fontWeight: '600' },
});
