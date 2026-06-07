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
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  api,
  type CustomConditionDto,
  type CustomConditionLimits,
} from '../../src/api/client';
import { Button } from '../../src/ui/Button';
import { Field } from '../../src/ui/Field';
import { IngredientInput } from '../../src/ui/IngredientInput';
import { SearchableChips } from '../../src/ui/SearchableChips';
import { TagInput } from '../../src/ui/TagInput';

function parseNumber(s: string): number | undefined {
  const n = Number(s.replace(',', '.'));
  return s.length === 0 || Number.isNaN(n) ? undefined : n;
}

export default function CustomConditionsScreen() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['custom-conditions'], queryFn: api.listCustomConditions });

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [bannedIngredients, setBannedIngredients] = useState<string[]>([]);
  const [bannedAliases, setBannedAliases] = useState<string[]>([]);
  const [bannedMethods, setBannedMethods] = useState<CookingMethod[]>([]);
  const [bannedMedia, setBannedMedia] = useState<CookingMedium[]>([]);
  const [carbs, setCarbs] = useState('');
  const [sugar, setSugar] = useState('');
  const [sodium, setSodium] = useState('');
  const [kcal, setKcal] = useState('');
  const [satFat, setSatFat] = useState('');
  const [carbsDay, setCarbsDay] = useState('');
  const [sugarDay, setSugarDay] = useState('');
  const [sodiumDay, setSodiumDay] = useState('');
  const [kcalDay, setKcalDay] = useState('');
  const [satFatDay, setSatFatDay] = useState('');

  const create = useMutation({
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
      return api.createCustomCondition({
        name: name.trim(),
        ...(notes.trim().length > 0 ? { notes: notes.trim() } : {}),
        limits,
        banned_ingredients: bannedIngredients,
        banned_allergen_aliases: bannedAliases,
        banned_cooking_methods: bannedMethods,
        banned_cooking_media: bannedMedia,
      });
    },
    onSuccess: () => {
      setName('');
      setNotes('');
      setBannedIngredients([]);
      setBannedAliases([]);
      setBannedMethods([]);
      setBannedMedia([]);
      setCarbs('');
      setSugar('');
      setSodium('');
      setKcal('');
      setSatFat('');
      setCarbsDay('');
      setSugarDay('');
      setSodiumDay('');
      setKcalDay('');
      setSatFatDay('');
      void queryClient.invalidateQueries({ queryKey: ['custom-conditions'] });
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteCustomCondition(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['custom-conditions'] }),
  });

  function confirmDelete(item: CustomConditionDto) {
    Alert.alert(`Delete "${item.name}"?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(item.id) },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Custom conditions' }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New custom condition</Text>
          <Text style={styles.hint}>
            Define a medical condition not in the built-in list. Limits and bans apply
            immediately for you. After submission an admin can approve it for everyone.
          </Text>

          <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Gout" />
          <Field
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Source, severity, etc."
          />

          <Text style={styles.sub}>Banned ingredients (auto-Unsafe when present)</Text>
          <IngredientInput
            label=""
            values={bannedIngredients}
            onChange={setBannedIngredients}
            placeholder="Search or add an ingredient…"
          />

          <Text style={styles.sub}>Banned allergen aliases (extra strings to match)</Text>
          <TagInput
            label=""
            values={bannedAliases}
            onChange={setBannedAliases}
            placeholder="e.g. shellfish"
          />

          <Text style={styles.sub}>Banned cooking methods</Text>
          <SearchableChips
            placeholder="Search cooking methods…"
            options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
            selected={bannedMethods}
            onToggle={(v) =>
              setBannedMethods((prev) =>
                prev.includes(v as CookingMethod)
                  ? prev.filter((x) => x !== v)
                  : [...prev, v as CookingMethod],
              )
            }
          />

          <Text style={styles.sub}>Banned: cooked in</Text>
          <SearchableChips
            placeholder="Search oils and fats…"
            options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
            selected={bannedMedia}
            onToggle={(v) =>
              setBannedMedia((prev) =>
                prev.includes(v as CookingMedium)
                  ? prev.filter((x) => x !== v)
                  : [...prev, v as CookingMedium],
              )
            }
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

          <Button
            label="Submit for review"
            onPress={() => create.mutate()}
            loading={create.isPending}
            disabled={name.trim().length === 0}
          />
        </View>

        <Text style={styles.sectionTitle}>Your custom conditions</Text>
        {(list.data?.items ?? []).length === 0 ? (
          <Text style={styles.empty}>None yet</Text>
        ) : (
          (list.data?.items ?? []).map((c) => (
            <View key={c.id} style={styles.item}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{c.name}</Text>
                <Text style={styles.itemMeta}>
                  {c.status === 'approved'
                    ? 'Approved · available to everyone'
                    : c.status === 'rejected'
                      ? 'Rejected by reviewer'
                      : 'Pending review · usable by you'}
                </Text>
                {c.banned_ingredients.length > 0 ? (
                  <Text style={styles.itemNotes}>Bans: {c.banned_ingredients.join(', ')}</Text>
                ) : null}
              </View>
              <Button label="Delete" variant="secondary" onPress={() => confirmDelete(c)} />
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  inner: { padding: 16, gap: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    gap: 12,
    elevation: 1,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  hint: { fontSize: 12, color: '#4a5568', lineHeight: 17 },
  sub: { fontSize: 13, fontWeight: '600', color: '#1a202c', marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a202c',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 8,
  },
  empty: { fontSize: 14, color: '#718096', fontStyle: 'italic' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    elevation: 1,
  },
  itemName: { fontSize: 15, fontWeight: '600', color: '#1a202c' },
  itemMeta: { fontSize: 12, color: '#718096', marginTop: 2 },
  itemNotes: { fontSize: 12, color: '#4a5568', marginTop: 4 },
});
