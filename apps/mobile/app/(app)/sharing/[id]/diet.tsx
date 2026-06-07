import {
  ALLERGENS,
  ALLERGEN_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  COOKING_MEDIA,
  COOKING_MEDIUM_LABELS,
  COOKING_METHODS,
  COOKING_METHOD_LABELS,
  type Allergen,
  type Condition,
  type CookingMedium,
  type CookingMethod,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  api,
  type CaregiverDietEditDto,
  type CustomConditionLimits,
} from '../../../../src/api/client';
import { Button } from '../../../../src/ui/Button';
import { builtinConditionDetail, customConditionDetail } from '../../../../src/ui/conditionInfo';
import { Field } from '../../../../src/ui/Field';
import { IngredientInput } from '../../../../src/ui/IngredientInput';
import { SearchableChips } from '../../../../src/ui/SearchableChips';
import { TagInput } from '../../../../src/ui/TagInput';

type AvailCondition = CaregiverDietEditDto['available_custom_conditions'][number];
type AvailAllergen = CaregiverDietEditDto['available_custom_allergens'][number];

function toggle<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

// merge server-provided customs with ones created this session, keeping each id once
// a locally-created custom can also reappear in the server list after a refetch (e.g. post-save) which would otherwise duplicate React keys
function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));
}

function parseNumber(raw: string): number | undefined {
  const n = Number(raw.replace(',', '.'));
  return raw.length === 0 || Number.isNaN(n) ? undefined : n;
}

function numToText(n: number | undefined): string {
  return n === undefined ? '' : String(n);
}

export default function CaregiverDietEditor() {
  const { t } = useTranslation();
  const lang = 'en' as const;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();

  const editor = useQuery({
    queryKey: ['caregiver-diet', id],
    queryFn: () => api.caregiverDiet(id!),
    enabled: !!id,
  });

  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [carbs, setCarbs] = useState('');
  const [sodium, setSodium] = useState('');
  const [kcal, setKcal] = useState('');
  const [sugar, setSugar] = useState('');
  const [hardMode, setHardMode] = useState(true);

  const [carbsDay, setCarbsDay] = useState('');
  const [sodiumDay, setSodiumDay] = useState('');
  const [kcalDay, setKcalDay] = useState('');
  const [sugarDay, setSugarDay] = useState('');
  const [satFatDay, setSatFatDay] = useState('');
  const [fatDay, setFatDay] = useState('');
  const [proteinDay, setProteinDay] = useState('');

  const [customConditionIds, setCustomConditionIds] = useState<string[]>([]);
  const [customAllergenIds, setCustomAllergenIds] = useState<string[]>([]);

  const [avoidMethods, setAvoidMethods] = useState<CookingMethod[]>([]);
  const [avoidMedia, setAvoidMedia] = useState<CookingMedium[]>([]);

  // customs the caregiver authors during this session, kept locally so we never have to refetch cuz a refetch would clobber unsaved edits
  const [createdConditions, setCreatedConditions] = useState<AvailCondition[]>([]);
  const [createdAllergens, setCreatedAllergens] = useState<AvailAllergen[]>([]);
  const [showNewCondition, setShowNewCondition] = useState(false);
  const [showNewAllergen, setShowNewAllergen] = useState(false);

  // seed the form once, guarding with a ref means a background refetch (e.g. on window focus) cant wipe the caregivers in-progress changes
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !editor.data) return;
    seeded.current = true;
    const d = editor.data.diet;
    setAllergens(d.allergens as Allergen[]);
    setConditions(d.conditions as Condition[]);
    setCarbs(numToText(d.limits.carbs_per_meal_g));
    setSodium(numToText(d.limits.sodium_per_meal_mg));
    setKcal(numToText(d.limits.kcal_per_meal));
    setSugar(numToText(d.limits.sugar_per_meal_g));
    setCarbsDay(numToText(d.limits.carbs_per_day_g));
    setSodiumDay(numToText(d.limits.sodium_per_day_mg));
    setKcalDay(numToText(d.limits.kcal_per_day));
    setSugarDay(numToText(d.limits.sugar_per_day_g));
    setSatFatDay(numToText(d.limits.sat_fat_per_day_g));
    setFatDay(numToText(d.limits.fat_per_day_g));
    setProteinDay(numToText(d.limits.protein_per_day_g));
    setHardMode(d.limit_mode === 'hard');
    setCustomConditionIds(d.custom_condition_ids ?? []);
    setCustomAllergenIds(d.custom_allergen_ids ?? []);
    setAvoidMethods((d.avoid_cooking_methods ?? []) as CookingMethod[]);
    setAvoidMedia((d.avoid_cooking_media ?? []) as CookingMedium[]);
  }, [editor.data]);

  const save = useMutation({
    mutationFn: async () => {
      const limits = {
        ...(parseNumber(carbs) !== undefined && { carbs_per_meal_g: parseNumber(carbs) }),
        ...(parseNumber(sodium) !== undefined && { sodium_per_meal_mg: parseNumber(sodium) }),
        ...(parseNumber(kcal) !== undefined && { kcal_per_meal: parseNumber(kcal) }),
        ...(parseNumber(sugar) !== undefined && { sugar_per_meal_g: parseNumber(sugar) }),
        ...(parseNumber(carbsDay) !== undefined && { carbs_per_day_g: parseNumber(carbsDay) }),
        ...(parseNumber(sodiumDay) !== undefined && { sodium_per_day_mg: parseNumber(sodiumDay) }),
        ...(parseNumber(kcalDay) !== undefined && { kcal_per_day: parseNumber(kcalDay) }),
        ...(parseNumber(sugarDay) !== undefined && { sugar_per_day_g: parseNumber(sugarDay) }),
        ...(parseNumber(satFatDay) !== undefined && { sat_fat_per_day_g: parseNumber(satFatDay) }),
        ...(parseNumber(fatDay) !== undefined && { fat_per_day_g: parseNumber(fatDay) }),
        ...(parseNumber(proteinDay) !== undefined && { protein_per_day_g: parseNumber(proteinDay) }),
      };
      return api.putCaregiverDiet(id!, {
        allergens,
        conditions,
        limits,
        limit_mode: hardMode ? 'hard' : 'soft',
        custom_condition_ids: customConditionIds,
        custom_allergen_ids: customAllergenIds,
        avoid_cooking_methods: avoidMethods,
        avoid_cooking_media: avoidMedia,
      });
    },
    onSuccess: () => {
      // the sharers profile changed so refresh both the editor and the "now" view which renders the avoid summary + re-evaluates food cards
      void queryClient.invalidateQueries({ queryKey: ['caregiver-diet', id] });
      void queryClient.invalidateQueries({ queryKey: ['caregiver-now', id] });
      Alert.alert('Saved', 'Dietary profile updated.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (err: Error) => Alert.alert(t('errors.unexpected'), err.message),
  });

  if (editor.isLoading || !editor.data) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <Stack.Screen options={{ title: 'Edit dietary profile' }} />
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      </SafeAreaView>
    );
  }

  const availableConditions: AvailCondition[] = dedupeById([
    ...editor.data.available_custom_conditions,
    ...createdConditions,
  ]);
  const availableAllergens: AvailAllergen[] = dedupeById([
    ...editor.data.available_custom_allergens,
    ...createdAllergens,
  ]);
  const sharerId = editor.data.sharer_id;
  // approved community allergens (created by someone else) graduate into the main list
  // the sharers own stay in their custom section
  const approvedOtherAllergens = availableAllergens.filter(
    (a) => a.status === 'approved' && a.created_by !== sharerId,
  );
  const ownAllergens = availableAllergens.filter((a) => a.created_by === sharerId);
  const approvedOtherConditions = availableConditions.filter(
    (c) => c.status === 'approved' && c.created_by !== sharerId,
  );
  const ownConditions = availableConditions.filter((c) => c.created_by === sharerId);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Edit dietary profile' }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>Editing on behalf of</Text>
          <Text style={styles.bannerEmail}>{editor.data.sharer_email}</Text>
          <Text style={styles.bannerNote}>
            Changes apply to their account immediately and are recorded in their caregiver access
            log. Custom allergens or conditions you add here belong to them, not to you.
          </Text>
        </View>

        <Section title={t('profile.allergens')}>
          <SearchableChips
            placeholder="Search allergens…"
            options={[
              ...ALLERGENS.map((a) => ({ value: a, label: ALLERGEN_LABELS[a][lang] })),
              ...approvedOtherAllergens.map((c) => ({ value: c.id, label: c.name })),
            ]}
            selected={[...allergens, ...customAllergenIds]}
            onToggle={(v) => {
              if ((ALLERGENS as readonly string[]).includes(v)) {
                setAllergens((prev) => toggle(prev, v as Allergen));
              } else {
                setCustomAllergenIds((prev) => toggle(prev, v));
              }
            }}
          />
        </Section>

        <Section title="Their custom allergens">
          {ownAllergens.length === 0 ? (
            <Text style={styles.hint}>This person has no custom allergens yet.</Text>
          ) : (
            <SearchableChips
              placeholder="Search their custom allergens…"
              options={ownAllergens.map((c) => ({
                value: c.id,
                label: c.status === 'pending' ? `${c.name} (pending)` : c.name,
              }))}
              selected={customAllergenIds}
              onToggle={(v) => setCustomAllergenIds((prev) => toggle(prev, v))}
            />
          )}
          {showNewAllergen ? (
            <NewAllergenForm
              shareId={id!}
              onCancel={() => setShowNewAllergen(false)}
              onCreated={(created) => {
                setCreatedAllergens((prev) => [
                  ...prev,
                  {
                    id: created.id,
                    name: created.name,
                    status: created.status,
                    created_by: created.created_by,
                  },
                ]);
                setCustomAllergenIds((prev) =>
                  prev.includes(created.id) ? prev : [...prev, created.id],
                );
                setShowNewAllergen(false);
              }}
            />
          ) : (
            <Button
              label="+ New custom allergen"
              variant="secondary"
              onPress={() => setShowNewAllergen(true)}
            />
          )}
        </Section>

        <Section title={t('profile.conditions')}>
          <SearchableChips
            placeholder="Search conditions…"
            options={[
              ...CONDITIONS.map((c) => ({ value: c, label: CONDITION_LABELS[c][lang] })),
              ...approvedOtherConditions.map((c) => ({ value: c.id, label: c.name })),
            ]}
            selected={[...conditions, ...customConditionIds]}
            onToggle={(v) => {
              if ((CONDITIONS as readonly string[]).includes(v)) {
                setConditions((prev) => toggle(prev, v as Condition));
              } else {
                setCustomConditionIds((prev) => toggle(prev, v));
              }
            }}
            describe={(v) => {
              if ((CONDITIONS as readonly string[]).includes(v)) return builtinConditionDetail(v as Condition);
              const it = availableConditions.find((c) => c.id === v);
              return it ? customConditionDetail(it) : null;
            }}
          />
        </Section>

        <Section title="Their custom conditions">
          {ownConditions.length === 0 ? (
            <Text style={styles.hint}>This person has no custom conditions yet.</Text>
          ) : (
            <SearchableChips
              placeholder="Search their custom conditions…"
              options={ownConditions.map((c) => ({
                value: c.id,
                label: c.status === 'pending' ? `${c.name} (pending)` : c.name,
              }))}
              selected={customConditionIds}
              onToggle={(v) => setCustomConditionIds((prev) => toggle(prev, v))}
              describe={(v) => {
                const it = availableConditions.find((c) => c.id === v);
                return it ? customConditionDetail(it) : null;
              }}
            />
          )}
          {showNewCondition ? (
            <NewConditionForm
              shareId={id!}
              onCancel={() => setShowNewCondition(false)}
              onCreated={(created) => {
                setCreatedConditions((prev) => [
                  ...prev,
                  {
                    id: created.id,
                    created_by: created.created_by,
                    name: created.name,
                    status: created.status,
                    banned_ingredients: created.banned_ingredients,
                    banned_allergen_aliases: created.banned_allergen_aliases,
                    banned_cooking_methods: created.banned_cooking_methods,
                    banned_cooking_media: created.banned_cooking_media,
                    limits: created.limits,
                  },
                ]);
                setCustomConditionIds((prev) =>
                  prev.includes(created.id) ? prev : [...prev, created.id],
                );
                setShowNewCondition(false);
              }}
            />
          ) : (
            <Button
              label="+ New custom condition"
              variant="secondary"
              onPress={() => setShowNewCondition(true)}
            />
          )}
        </Section>

        <Section title="Avoid cooking methods">
          <Text style={styles.hint}>Any dish cooked this way will be flagged Unsafe.</Text>
          <SearchableChips
            placeholder="Search cooking methods…"
            options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
            selected={avoidMethods}
            onToggle={(v) => setAvoidMethods((prev) => toggle(prev, v as CookingMethod))}
          />
        </Section>

        <Section title="Avoid food cooked in">
          <Text style={styles.hint}>Any dish cooked in these will be flagged Unsafe.</Text>
          <SearchableChips
            placeholder="Search oils and fats…"
            options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
            selected={avoidMedia}
            onToggle={(v) => setAvoidMedia((prev) => toggle(prev, v as CookingMedium))}
          />
        </Section>

        <Section title={t('profile.limits')}>
          <Field label={t('profile.carbs')} value={carbs} onChangeText={setCarbs} keyboardType="numeric" />
          <Field label={t('profile.sodium')} value={sodium} onChangeText={setSodium} keyboardType="numeric" />
          <Field label={t('profile.kcal')} value={kcal} onChangeText={setKcal} keyboardType="numeric" />
          <Field label={t('profile.sugar')} value={sugar} onChangeText={setSugar} keyboardType="numeric" />
          <View style={styles.modeRow}>
            <View style={styles.modeText}>
              <Text style={styles.modeLabel}>{t('profile.limitMode')}</Text>
              <Text style={styles.modeValue}>
                {hardMode ? t('profile.limitHard') : t('profile.limitSoft')}
              </Text>
            </View>
            <Switch value={hardMode} onValueChange={setHardMode} />
          </View>
        </Section>

        <Section title={t('profileDay.sectionTitle')}>
          <Field label={t('profileDay.carbs')} value={carbsDay} onChangeText={setCarbsDay} keyboardType="numeric" />
          <Field label={t('profileDay.sodium')} value={sodiumDay} onChangeText={setSodiumDay} keyboardType="numeric" />
          <Field label={t('profileDay.kcal')} value={kcalDay} onChangeText={setKcalDay} keyboardType="numeric" />
          <Field label={t('profileDay.sugar')} value={sugarDay} onChangeText={setSugarDay} keyboardType="numeric" />
          <Field label={t('profileDay.satFat')} value={satFatDay} onChangeText={setSatFatDay} keyboardType="numeric" />
          <Field label={t('profileDay.fat')} value={fatDay} onChangeText={setFatDay} keyboardType="numeric" />
          <Field label={t('profileDay.protein')} value={proteinDay} onChangeText={setProteinDay} keyboardType="numeric" />
        </Section>

        <Button label={t('common.save')} onPress={() => save.mutate()} loading={save.isPending} />
      </ScrollView>
    </SafeAreaView>
  );
}

function NewAllergenForm({
  shareId,
  onCreated,
  onCancel,
}: {
  shareId: string;
  onCreated: (created: {
    id: string;
    name: string;
    status: 'pending' | 'approved' | 'rejected';
    created_by: string;
  }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const create = useMutation({
    mutationFn: () =>
      api.caregiverCreateCustomAllergen(shareId, {
        name: name.trim(),
        ...(notes.trim().length > 0 ? { notes: notes.trim() } : {}),
      }),
    onSuccess: (created) => onCreated(created),
    onError: (err: Error) => Alert.alert('Error', err.message),
  });
  return (
    <View style={styles.newCard}>
      <Text style={styles.newTitle}>New custom allergen</Text>
      <Text style={styles.hint}>
        Added to this person&apos;s account, pending admin review but usable for them right away.
        Tick it above and Save to apply it to their profile.
      </Text>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. kiwi" />
      <Field
        label="Notes (optional)"
        value={notes}
        onChangeText={setNotes}
        placeholder="Common ingredient names, severity…"
      />
      <View style={styles.formButtons}>
        <Button label="Cancel" variant="secondary" onPress={onCancel} />
        <Button
          label="Add"
          onPress={() => create.mutate()}
          loading={create.isPending}
          disabled={name.trim().length === 0}
        />
      </View>
    </View>
  );
}

function NewConditionForm({
  shareId,
  onCreated,
  onCancel,
}: {
  shareId: string;
  onCreated: (created: {
    id: string;
    created_by: string;
    name: string;
    status: 'pending' | 'approved' | 'rejected';
    banned_ingredients: string[];
    banned_allergen_aliases: string[];
    banned_cooking_methods: string[];
    banned_cooking_media: string[];
    limits: CustomConditionLimits;
  }) => void;
  onCancel: () => void;
}) {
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

  const create = useMutation({
    mutationFn: () => {
      const limits: CustomConditionLimits = {
        ...(parseNumber(carbs) !== undefined && { carbs_per_meal_g: parseNumber(carbs) }),
        ...(parseNumber(sugar) !== undefined && { sugar_per_meal_g: parseNumber(sugar) }),
        ...(parseNumber(sodium) !== undefined && { sodium_per_meal_mg: parseNumber(sodium) }),
        ...(parseNumber(kcal) !== undefined && { kcal_per_meal: parseNumber(kcal) }),
        ...(parseNumber(satFat) !== undefined && { sat_fat_per_meal_g: parseNumber(satFat) }),
      };
      return api.caregiverCreateCustomCondition(shareId, {
        name: name.trim(),
        ...(notes.trim().length > 0 ? { notes: notes.trim() } : {}),
        limits,
        banned_ingredients: bannedIngredients,
        banned_allergen_aliases: bannedAliases,
        banned_cooking_methods: bannedMethods,
        banned_cooking_media: bannedMedia,
      });
    },
    onSuccess: (created) => onCreated(created),
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  return (
    <View style={styles.newCard}>
      <Text style={styles.newTitle}>New custom condition</Text>
      <Text style={styles.hint}>
        Added to this person&apos;s account, pending admin review but usable for them right away.
        Tick it above and Save to apply it to their profile.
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
      <TagInput label="" values={bannedAliases} onChange={setBannedAliases} placeholder="e.g. shellfish" />

      <Text style={styles.sub}>Banned cooking methods</Text>
      <SearchableChips
        placeholder="Search cooking methods…"
        options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
        selected={bannedMethods}
        onToggle={(v) => setBannedMethods((prev) => toggle(prev, v as CookingMethod))}
      />

      <Text style={styles.sub}>Banned: cooked in</Text>
      <SearchableChips
        placeholder="Search oils and fats…"
        options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
        selected={bannedMedia}
        onToggle={(v) => setBannedMedia((prev) => toggle(prev, v as CookingMedium))}
      />

      <Text style={styles.sub}>Per-meal limits</Text>
      <Field label="Carbs (g)" value={carbs} onChangeText={setCarbs} keyboardType="numeric" />
      <Field label="Sugar (g)" value={sugar} onChangeText={setSugar} keyboardType="numeric" />
      <Field label="Sodium (mg)" value={sodium} onChangeText={setSodium} keyboardType="numeric" />
      <Field label="Calories" value={kcal} onChangeText={setKcal} keyboardType="numeric" />
      <Field label="Sat fat (g)" value={satFat} onChangeText={setSatFat} keyboardType="numeric" />

      <View style={styles.formButtons}>
        <Button label="Cancel" variant="secondary" onPress={onCancel} />
        <Button
          label="Add"
          onPress={() => create.mutate()}
          loading={create.isPending}
          disabled={name.trim().length === 0}
        />
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  inner: { padding: 24, gap: 24 },
  banner: {
    backgroundColor: '#ebf8ff',
    borderRadius: 10,
    padding: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: '#bee3f8',
  },
  bannerTitle: { fontSize: 12, color: '#2b6cb0', fontWeight: '600', textTransform: 'uppercase' },
  bannerEmail: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  bannerNote: { fontSize: 12, color: '#4a5568', marginTop: 4 },
  section: { gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#1a202c' },
  hint: { fontSize: 12, color: '#718096' },
  sub: { fontSize: 13, fontWeight: '600', color: '#1a202c', marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, gap: 12 },
  modeText: { flex: 1 },
  modeLabel: { fontSize: 14, fontWeight: '500', color: '#2d3748' },
  modeValue: { fontSize: 12, color: '#718096' },
  newCard: {
    backgroundColor: '#f7fafc',
    borderRadius: 10,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  newTitle: { fontSize: 15, fontWeight: '700', color: '#1a202c' },
  formButtons: { flexDirection: 'row', gap: 12, justifyContent: 'flex-end' },
});
