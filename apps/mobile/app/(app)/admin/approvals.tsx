import {
  COOKING_MEDIA,
  COOKING_MEDIUM_LABELS,
  COOKING_METHODS,
  COOKING_METHOD_LABELS,
  type CookingMedium,
  type CookingMethod,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  api,
  type AdminCustomAllergenDto,
  type AdminCustomConditionDto,
  type CustomConditionLimits,
} from '../../../src/api/client';
import { Button } from '../../../src/ui/Button';
import { Field } from '../../../src/ui/Field';
import { IngredientInput } from '../../../src/ui/IngredientInput';
import { SearchableChips } from '../../../src/ui/SearchableChips';
import { TagInput } from '../../../src/ui/TagInput';

type Tab = 'conditions' | 'allergens';

function parseNumber(s: string): number | undefined {
  const n = Number(s.replace(',', '.'));
  return s.length === 0 || Number.isNaN(n) ? undefined : n;
}
function numToText(n: number | undefined): string {
  return n === undefined ? '' : String(n);
}
function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export default function AdminApprovals() {
  const [tab, setTab] = useState<Tab>('conditions');
  const conditions = useQuery({
    queryKey: ['admin-conditions', 'pending'],
    queryFn: () => api.adminListConditions('pending'),
  });
  const allergens = useQuery({
    queryKey: ['admin-allergens', 'pending'],
    queryFn: () => api.adminListAllergens('pending'),
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Review queue' }} />
      <View style={styles.tabBar}>
        <TabBtn label={`Conditions${counter(conditions.data?.items.length)}`} active={tab === 'conditions'} onPress={() => setTab('conditions')} />
        <TabBtn label={`Allergens${counter(allergens.data?.items.length)}`} active={tab === 'allergens'} onPress={() => setTab('allergens')} />
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {tab === 'conditions' ? (
          conditions.isLoading ? (
            <ActivityIndicator style={{ padding: 24 }} />
          ) : (conditions.data?.items ?? []).length === 0 ? (
            <Text style={styles.empty}>Nothing pending. All caught up.</Text>
          ) : (
            conditions.data!.items.map((c) => <ConditionCard key={c.id} item={c} />)
          )
        ) : allergens.isLoading ? (
          <ActivityIndicator style={{ padding: 24 }} />
        ) : (allergens.data?.items ?? []).length === 0 ? (
          <Text style={styles.empty}>Nothing pending. All caught up.</Text>
        ) : (
          allergens.data!.items.map((a) => <AllergenCard key={a.id} item={a} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function counter(n: number | undefined): string {
  return n && n > 0 ? ` (${n})` : '';
}

function ConditionCard({ item }: { item: AdminCustomConditionDto }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(item.name);
  const [notes, setNotes] = useState(item.notes ?? '');
  const [bannedIngredients, setBannedIngredients] = useState<string[]>(item.banned_ingredients);
  const [bannedAliases, setBannedAliases] = useState<string[]>(item.banned_allergen_aliases);
  const [bannedMethods, setBannedMethods] = useState<CookingMethod[]>(
    item.banned_cooking_methods as CookingMethod[],
  );
  const [bannedMedia, setBannedMedia] = useState<CookingMedium[]>(
    item.banned_cooking_media as CookingMedium[],
  );
  const L = item.limits;
  const [carbs, setCarbs] = useState(numToText(L.carbs_per_meal_g));
  const [sugar, setSugar] = useState(numToText(L.sugar_per_meal_g));
  const [sodium, setSodium] = useState(numToText(L.sodium_per_meal_mg));
  const [kcal, setKcal] = useState(numToText(L.kcal_per_meal));
  const [satFat, setSatFat] = useState(numToText(L.sat_fat_per_meal_g));
  const [carbsDay, setCarbsDay] = useState(numToText(L.carbs_per_day_g));
  const [sugarDay, setSugarDay] = useState(numToText(L.sugar_per_day_g));
  const [sodiumDay, setSodiumDay] = useState(numToText(L.sodium_per_day_mg));
  const [kcalDay, setKcalDay] = useState(numToText(L.kcal_per_day));
  const [satFatDay, setSatFatDay] = useState(numToText(L.sat_fat_per_day_g));

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-conditions', 'pending'] });

  const save = useMutation({
    mutationFn: () => {
      const limits: CustomConditionLimits = {
        ...(parseNumber(carbs) !== undefined && { carbs_per_meal_g: parseNumber(carbs) }),
        ...(parseNumber(sugar) !== undefined && { sugar_per_meal_g: parseNumber(sugar) }),
        ...(parseNumber(sodium) !== undefined && { sodium_per_meal_mg: parseNumber(sodium) }),
        ...(parseNumber(kcal) !== undefined && { kcal_per_meal: parseNumber(kcal) }),
        ...(parseNumber(satFat) !== undefined && { sat_fat_per_meal_g: parseNumber(satFat) }),
        ...(parseNumber(carbsDay) !== undefined && { carbs_per_day_g: parseNumber(carbsDay) }),
        ...(parseNumber(sugarDay) !== undefined && { sugar_per_day_g: parseNumber(sugarDay) }),
        ...(parseNumber(sodiumDay) !== undefined && { sodium_per_day_mg: parseNumber(sodiumDay) }),
        ...(parseNumber(kcalDay) !== undefined && { kcal_per_day: parseNumber(kcalDay) }),
        ...(parseNumber(satFatDay) !== undefined && { sat_fat_per_day_g: parseNumber(satFatDay) }),
      };
      return api.adminUpdateCondition(item.id, {
        name: name.trim(),
        notes: notes.trim(),
        limits,
        banned_ingredients: bannedIngredients,
        banned_allergen_aliases: bannedAliases,
        banned_cooking_methods: bannedMethods,
        banned_cooking_media: bannedMedia,
      });
    },
    onSuccess: () => {
      void invalidate();
      Alert.alert('Saved', 'Edits stored. You can now approve it.');
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  const review = useMutation({
    mutationFn: (action: 'approve' | 'reject') => api.adminReviewCondition(item.id, action),
    onSuccess: () => void invalidate(),
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  return (
    <View style={styles.card}>
      <Text style={styles.cardName}>{item.name}</Text>
      <Text style={styles.cardMeta}>by {item.created_by_email ?? 'unknown'}</Text>
      {item.banned_ingredients.length > 0 ? (
        <Text style={styles.cardSummary}>Bans: {item.banned_ingredients.join(', ')}</Text>
      ) : null}

      <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8}>
        <Text style={styles.editToggle}>{open ? 'Hide editor ▲' : 'Edit before approving ▼'}</Text>
      </Pressable>

      {open ? (
        <View style={styles.editor}>
          <Field label="Name" value={name} onChangeText={setName} />
          <Field label="Notes" value={notes} onChangeText={setNotes} />
          <Text style={styles.sub}>Banned ingredients</Text>
          <IngredientInput label="" values={bannedIngredients} onChange={setBannedIngredients} placeholder="Search or add an ingredient…" />
          <Text style={styles.sub}>Banned allergen aliases</Text>
          <TagInput label="" values={bannedAliases} onChange={setBannedAliases} placeholder="e.g. shellfish" />
          <Text style={styles.sub}>Banned cooking methods</Text>
          <SearchableChips
            placeholder="Search cooking methods…"
            options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
            selected={bannedMethods}
            onToggle={(v) => setBannedMethods((p) => toggle(p, v as CookingMethod))}
          />
          <Text style={styles.sub}>Banned: cooked in</Text>
          <SearchableChips
            placeholder="Search oils and fats…"
            options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
            selected={bannedMedia}
            onToggle={(v) => setBannedMedia((p) => toggle(p, v as CookingMedium))}
          />
          <Text style={styles.sub}>Per-meal limits</Text>
          <Field label="Carbs (g)" value={carbs} onChangeText={setCarbs} keyboardType="numeric" />
          <Field label="Sugar (g)" value={sugar} onChangeText={setSugar} keyboardType="numeric" />
          <Field label="Sodium (mg)" value={sodium} onChangeText={setSodium} keyboardType="numeric" />
          <Field label="Calories" value={kcal} onChangeText={setKcal} keyboardType="numeric" />
          <Field label="Sat fat (g)" value={satFat} onChangeText={setSatFat} keyboardType="numeric" />
          <Text style={styles.sub}>Per-day limits</Text>
          <Field label="Carbs / day (g)" value={carbsDay} onChangeText={setCarbsDay} keyboardType="numeric" />
          <Field label="Sugar / day (g)" value={sugarDay} onChangeText={setSugarDay} keyboardType="numeric" />
          <Field label="Sodium / day (mg)" value={sodiumDay} onChangeText={setSodiumDay} keyboardType="numeric" />
          <Field label="Calories / day" value={kcalDay} onChangeText={setKcalDay} keyboardType="numeric" />
          <Field label="Sat fat / day (g)" value={satFatDay} onChangeText={setSatFatDay} keyboardType="numeric" />
          <Button label="Save edits" variant="secondary" onPress={() => save.mutate()} loading={save.isPending} />
        </View>
      ) : null}

      <View style={styles.reviewRow}>
        <Button label="Reject" variant="secondary" onPress={() => review.mutate('reject')} loading={review.isPending} />
        <Button label="Approve" onPress={() => review.mutate('approve')} loading={review.isPending} />
      </View>
    </View>
  );
}

function AllergenCard({ item }: { item: AdminCustomAllergenDto }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(item.name);
  const [notes, setNotes] = useState(item.notes ?? '');

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-allergens', 'pending'] });

  const save = useMutation({
    mutationFn: () => api.adminUpdateAllergen(item.id, { name: name.trim(), notes: notes.trim() }),
    onSuccess: () => {
      void invalidate();
      Alert.alert('Saved', 'Edits stored. You can now approve it.');
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });
  const review = useMutation({
    mutationFn: (action: 'approve' | 'reject') => api.adminReviewAllergen(item.id, action),
    onSuccess: () => void invalidate(),
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  return (
    <View style={styles.card}>
      <Text style={styles.cardName}>{item.name}</Text>
      <Text style={styles.cardMeta}>by {item.created_by_email ?? 'unknown'}</Text>
      {item.notes ? <Text style={styles.cardSummary}>{item.notes}</Text> : null}

      <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8}>
        <Text style={styles.editToggle}>{open ? 'Hide editor ▲' : 'Edit before approving ▼'}</Text>
      </Pressable>
      {open ? (
        <View style={styles.editor}>
          <Field label="Name" value={name} onChangeText={setName} />
          <Field label="Notes" value={notes} onChangeText={setNotes} />
          <Button label="Save edits" variant="secondary" onPress={() => save.mutate()} loading={save.isPending} />
        </View>
      ) : null}

      <View style={styles.reviewRow}>
        <Button label="Reject" variant="secondary" onPress={() => review.mutate('reject')} loading={review.isPending} />
        <Button label="Approve" onPress={() => review.mutate('approve')} loading={review.isPending} />
      </View>
    </View>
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
  tabBar: { flexDirection: 'row', margin: 12, backgroundColor: '#fff', borderRadius: 10, overflow: 'hidden', elevation: 1 },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#2b6cb0' },
  tabBtnText: { fontSize: 14, color: '#718096', fontWeight: '500' },
  tabBtnTextActive: { color: '#fff', fontWeight: '700' },
  list: { paddingHorizontal: 12, paddingBottom: 24, gap: 10 },
  empty: { textAlign: 'center', color: '#718096', fontSize: 13, padding: 24, fontStyle: 'italic' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 6, elevation: 1 },
  cardName: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  cardMeta: { fontSize: 12, color: '#718096' },
  cardSummary: { fontSize: 13, color: '#4a5568' },
  editToggle: { fontSize: 13, color: '#2b6cb0', fontWeight: '600', marginTop: 4 },
  editor: { gap: 10, marginTop: 6, borderTopWidth: 1, borderTopColor: '#edf2f7', paddingTop: 10 },
  sub: { fontSize: 13, fontWeight: '600', color: '#1a202c', marginTop: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reviewRow: { flexDirection: 'row', gap: 12, justifyContent: 'flex-end', marginTop: 8 },
});
