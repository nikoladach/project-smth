import {
  ALLERGENS,
  ALLERGEN_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  COOKING_MEDIA,
  COOKING_MEDIUM_LABELS,
  COOKING_METHODS,
  COOKING_METHOD_LABELS,
  DietProfileSchema,
  ACTIVITY_LABELS,
  GOAL_LABELS,
  SEX_LABELS,
  recommendDailyTargets,
  type Allergen,
  type Condition,
  type CookingMedium,
  type CookingMethod,
  type DietProfile,
  type ActivityLevel,
  type Goal,
  type Sex,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api/client';
import { useAuth } from '../../src/stores/auth';
import { useDietProfile } from '../../src/stores/diet';
import { Button } from '../../src/ui/Button';
import { Chip } from '../../src/ui/Chip';
import { builtinConditionDetail, customConditionDetail } from '../../src/ui/conditionInfo';
import { Field } from '../../src/ui/Field';
import { SearchableChips } from '../../src/ui/SearchableChips';

const GOALS = Object.keys(GOAL_LABELS) as Goal[];
const ACTIVITIES = Object.keys(ACTIVITY_LABELS) as ActivityLevel[];
const SEXES = Object.keys(SEX_LABELS) as Sex[];

function toggle<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

function parseNumber(raw: string): number | undefined {
  const n = Number(raw.replace(',', '.'));
  return raw.length === 0 || Number.isNaN(n) ? undefined : n;
}

function numToText(n: number | undefined): string {
  return n === undefined ? '' : String(n);
}

export default function Profile() {
  const { t } = useTranslation();
  const lang = 'en' as const;
  const router = useRouter();
  const queryClient = useQueryClient();
  const uid = useAuth((s) => s.user?.id);
  const setStoredProfile = useDietProfile((s) => s.set);

  const diet = useQuery({ queryKey: ['diet'], queryFn: api.getDiet });
  const customConditions = useQuery({
    queryKey: ['custom-conditions'],
    queryFn: api.listCustomConditions,
  });
  const customAllergens = useQuery({
    queryKey: ['custom-allergens'],
    queryFn: api.listCustomAllergens,
  });

  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [carbs, setCarbs] = useState('');
  const [sodium, setSodium] = useState('');
  const [kcal, setKcal] = useState('');
  const [sugar, setSugar] = useState('');
  const [hardMode, setHardMode] = useState(true);

  // per-day fields
  const [carbsDay, setCarbsDay] = useState('');
  const [sodiumDay, setSodiumDay] = useState('');
  const [kcalDay, setKcalDay] = useState('');
  const [sugarDay, setSugarDay] = useState('');
  const [satFatDay, setSatFatDay] = useState('');
  const [fatDay, setFatDay] = useState('');
  const [proteinDay, setProteinDay] = useState('');

  // custom links
  const [customConditionIds, setCustomConditionIds] = useState<string[]>([]);
  const [customAllergenIds, setCustomAllergenIds] = useState<string[]>([]);

  // cooking-method / cooking-medium avoidance
  const [avoidMethods, setAvoidMethods] = useState<CookingMethod[]>([]);
  const [avoidMedia, setAvoidMedia] = useState<CookingMedium[]>([]);

  // "about you" stats (drive target recommendations)
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [ageYears, setAgeYears] = useState('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [activity, setActivity] = useState<ActivityLevel | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);

  useEffect(() => {
    if (!diet.data) return;
    setAllergens(diet.data.allergens as Allergen[]);
    setConditions(diet.data.conditions as Condition[]);
    setCarbs(numToText(diet.data.limits.carbs_per_meal_g));
    setSodium(numToText(diet.data.limits.sodium_per_meal_mg));
    setKcal(numToText(diet.data.limits.kcal_per_meal));
    setSugar(numToText(diet.data.limits.sugar_per_meal_g));
    setCarbsDay(numToText(diet.data.limits.carbs_per_day_g));
    setSodiumDay(numToText(diet.data.limits.sodium_per_day_mg));
    setKcalDay(numToText(diet.data.limits.kcal_per_day));
    setSugarDay(numToText(diet.data.limits.sugar_per_day_g));
    setSatFatDay(numToText(diet.data.limits.sat_fat_per_day_g));
    setFatDay(numToText(diet.data.limits.fat_per_day_g));
    setProteinDay(numToText(diet.data.limits.protein_per_day_g));
    setHardMode(diet.data.limit_mode === 'hard');
    setCustomConditionIds(diet.data.custom_condition_ids ?? []);
    setCustomAllergenIds(diet.data.custom_allergen_ids ?? []);
    setAvoidMethods((diet.data.avoid_cooking_methods ?? []) as CookingMethod[]);
    setAvoidMedia((diet.data.avoid_cooking_media ?? []) as CookingMedium[]);
    setWeightKg(numToText(diet.data.weight_kg ?? undefined));
    setHeightCm(numToText(diet.data.height_cm ?? undefined));
    setAgeYears(numToText(diet.data.age ?? undefined));
    setSex((diet.data.sex ?? null) as Sex | null);
    setActivity((diet.data.activity_level ?? null) as ActivityLevel | null);
    setGoal((diet.data.goal ?? null) as Goal | null);
  }, [diet.data]);

  function suggestTargets() {
    const rec = recommendDailyTargets({
      weight_kg: parseNumber(weightKg),
      height_cm: parseNumber(heightCm),
      age: parseNumber(ageYears),
      sex: sex ?? undefined,
      activity_level: activity ?? undefined,
      goal: goal ?? undefined,
    });
    if (!rec) {
      Alert.alert('Add your stats', 'Fill in weight, height, age, sex, activity and a goal first.');
      return;
    }
    setKcalDay(String(rec.kcal_per_day));
    setProteinDay(String(rec.protein_per_day_g));
    setCarbsDay(String(rec.carbs_per_day_g));
    setFatDay(String(rec.fat_per_day_g));
  }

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
      const updated = await api.putDiet({
        allergens,
        conditions,
        limits,
        limit_mode: hardMode ? 'hard' : 'soft',
        custom_condition_ids: customConditionIds,
        custom_allergen_ids: customAllergenIds,
        avoid_cooking_methods: avoidMethods,
        avoid_cooking_media: avoidMedia,
        ...(parseNumber(weightKg) !== undefined ? { weight_kg: parseNumber(weightKg) } : {}),
        ...(parseNumber(heightCm) !== undefined ? { height_cm: parseNumber(heightCm) } : {}),
        ...(parseNumber(ageYears) !== undefined ? { age: parseNumber(ageYears) } : {}),
        ...(sex ? { sex } : {}),
        ...(activity ? { activity_level: activity } : {}),
        ...(goal ? { goal } : {}),
      });
      // build the in-memory engine-ready DietProfile from the response which includes the resolved custom objects
      const profile: DietProfile = DietProfileSchema.parse({
        allergens: updated.allergens,
        conditions: updated.conditions,
        limits: updated.limits,
        limit_mode: updated.limit_mode,
        custom_conditions: updated.custom_conditions ?? [],
        custom_allergens: updated.custom_allergens ?? [],
        avoid_cooking_methods: updated.avoid_cooking_methods ?? [],
        avoid_cooking_media: updated.avoid_cooking_media ?? [],
      });
      return {
        profile,
        ids: {
          custom_condition_ids: updated.custom_condition_ids ?? [],
          custom_allergen_ids: updated.custom_allergen_ids ?? [],
        },
      };
    },
    onSuccess: ({ profile, ids }) => {
      setStoredProfile(profile, ids);
      void queryClient.invalidateQueries({ queryKey: ['diet'] });
      Alert.alert(t('profile.saved'));
    },
    onError: (err: Error) => Alert.alert(t('errors.unexpected'), err.message),
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('profile.title') }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <Section title={t('profile.allergens')}>
          <SearchableChips
            placeholder="Search allergens…"
            options={[
              ...ALLERGENS.map((a) => ({ value: a, label: ALLERGEN_LABELS[a][lang] })),
              // community allergens that an admin approved (created by someone else) graduate into the normal list and look like built-ins
              ...(customAllergens.data?.items ?? [])
                .filter((c) => c.status === 'approved' && c.created_by !== uid)
                .map((c) => ({ value: c.id, label: c.name })),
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

        <Section title="My custom allergens">
          <SearchableChips
            placeholder="Search your custom allergens…"
            // only the ones I created, even after approval they live here (not duplicated in the list above) so that list stays clean
            options={(customAllergens.data?.items ?? [])
              .filter((c) => c.created_by === uid)
              .map((c) => ({
                value: c.id,
                label: c.status === 'pending' ? `${c.name} (pending)` : c.name,
              }))}
            selected={customAllergenIds}
            onToggle={(v) => setCustomAllergenIds((prev) => toggle(prev, v))}
            emptyText="None yet"
          />
          <Button
            label="Manage custom allergens"
            variant="secondary"
            onPress={() => router.push('/(app)/custom-allergens')}
          />
        </Section>

        <Section title={t('profile.conditions')}>
          <SearchableChips
            placeholder="Search conditions…"
            options={[
              ...CONDITIONS.map((c) => ({ value: c, label: CONDITION_LABELS[c][lang] })),
              ...(customConditions.data?.items ?? [])
                .filter((c) => c.status === 'approved' && c.created_by !== uid)
                .map((c) => ({ value: c.id, label: c.name })),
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
              const it = customConditions.data?.items.find((c) => c.id === v);
              return it ? customConditionDetail(it) : null;
            }}
          />
        </Section>

        <Section title="My custom conditions">
          <SearchableChips
            placeholder="Search your custom conditions…"
            options={(customConditions.data?.items ?? [])
              .filter((c) => c.created_by === uid)
              .map((c) => ({
                value: c.id,
                label: c.status === 'pending' ? `${c.name} (pending)` : c.name,
              }))}
            selected={customConditionIds}
            onToggle={(v) => setCustomConditionIds((prev) => toggle(prev, v))}
            emptyText="None yet"
            describe={(v) => {
              const it = customConditions.data?.items.find((c) => c.id === v);
              return it ? customConditionDetail(it) : null;
            }}
          />
          <Button
            label="Manage custom conditions"
            variant="secondary"
            onPress={() => router.push('/(app)/custom-conditions')}
          />
        </Section>

        <Section title="Avoid cooking methods">
          <Text style={{ fontSize: 12, color: '#718096' }}>
            Any dish cooked this way will be flagged Unsafe.
          </Text>
          <SearchableChips
            placeholder="Search cooking methods…"
            options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
            selected={avoidMethods}
            onToggle={(v) => setAvoidMethods((prev) => toggle(prev, v as CookingMethod))}
          />
        </Section>

        <Section title="Avoid food cooked in">
          <Text style={{ fontSize: 12, color: '#718096' }}>
            Any dish cooked in these will be flagged Unsafe.
          </Text>
          <SearchableChips
            placeholder="Search oils and fats…"
            options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
            selected={avoidMedia}
            onToggle={(v) => setAvoidMedia((prev) => toggle(prev, v as CookingMedium))}
          />
        </Section>

        <Section title="About you">
          <Text style={{ fontSize: 12, color: '#718096' }}>
            Used to suggest daily calorie and macro targets. Not used for safety verdicts.
          </Text>
          <Field label="Weight (kg)" value={weightKg} onChangeText={setWeightKg} keyboardType="numeric" />
          <Field label="Height (cm)" value={heightCm} onChangeText={setHeightCm} keyboardType="numeric" />
          <Field label="Age" value={ageYears} onChangeText={setAgeYears} keyboardType="numeric" />
          <Text style={styles.statLabel}>Sex</Text>
          <View style={styles.chipRow}>
            {SEXES.map((s) => (
              <Chip key={s} label={SEX_LABELS[s].en} selected={sex === s} onPress={() => setSex(s)} />
            ))}
          </View>
          <Text style={styles.statLabel}>Activity level</Text>
          <View style={styles.chipRow}>
            {ACTIVITIES.map((a) => (
              <Chip key={a} label={ACTIVITY_LABELS[a].en} selected={activity === a} onPress={() => setActivity(a)} />
            ))}
          </View>
          <Text style={styles.statLabel}>Goal</Text>
          <View style={styles.chipRow}>
            {GOALS.map((g) => (
              <Chip key={g} label={GOAL_LABELS[g].en} selected={goal === g} onPress={() => setGoal(g)} />
            ))}
          </View>
          <Button label="Suggest daily targets from my stats" variant="secondary" onPress={suggestTargets} />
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
  inner: { padding: 24, gap: 24 },
  section: { gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#1a202c' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statLabel: { fontSize: 14, fontWeight: '500', color: '#2d3748', marginTop: 4 },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    gap: 12,
  },
  modeText: { flex: 1 },
  modeLabel: { fontSize: 14, fontWeight: '500', color: '#2d3748' },
  modeValue: { fontSize: 12, color: '#718096' },
});
