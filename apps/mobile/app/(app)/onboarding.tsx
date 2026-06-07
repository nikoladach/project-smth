import {
  ACTIVITY_LABELS,
  GOAL_LABELS,
  SEX_LABELS,
  recommendDailyTargets,
  type ActivityLevel,
  type Goal,
  type Sex,
} from '@app/shared';
import { useMutation } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api/client';
import { Button } from '../../src/ui/Button';
import { Chip } from '../../src/ui/Chip';
import { Field } from '../../src/ui/Field';

function num(s: string): number | undefined {
  const n = Number(s.replace(',', '.'));
  return s.length === 0 || Number.isNaN(n) ? undefined : n;
}

const GOALS = Object.keys(GOAL_LABELS) as Goal[];
const ACTIVITIES = Object.keys(ACTIVITY_LABELS) as ActivityLevel[];
const SEXES = Object.keys(SEX_LABELS) as Sex[];

export default function Onboarding() {
  const router = useRouter();

  const [goal, setGoal] = useState<Goal>('maintain');
  const [sex, setSex] = useState<Sex | null>(null);
  const [activity, setActivity] = useState<ActivityLevel | null>(null);
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [age, setAge] = useState('');

  const rec = useMemo(
    () =>
      recommendDailyTargets({
        weight_kg: num(weight),
        height_cm: num(height),
        age: num(age),
        sex: sex ?? undefined,
        activity_level: activity ?? undefined,
        goal,
      }),
    [weight, height, age, sex, activity, goal],
  );

  const apply = useMutation({
    mutationFn: async () => {
      let current: Awaited<ReturnType<typeof api.getDiet>> | null = null;
      try {
        current = await api.getDiet();
      } catch {
        current = null;
      }
      const limits = {
        ...(current?.limits ?? {}),
        ...(rec
          ? {
              kcal_per_day: rec.kcal_per_day,
              protein_per_day_g: rec.protein_per_day_g,
              carbs_per_day_g: rec.carbs_per_day_g,
              fat_per_day_g: rec.fat_per_day_g,
            }
          : {}),
      };
      await api.putDiet({
        allergens: current?.allergens ?? [],
        conditions: current?.conditions ?? [],
        limits,
        limit_mode: current?.limit_mode ?? 'hard',
        custom_condition_ids: current?.custom_condition_ids ?? [],
        custom_allergen_ids: current?.custom_allergen_ids ?? [],
        avoid_cooking_methods: current?.avoid_cooking_methods ?? [],
        avoid_cooking_media: current?.avoid_cooking_media ?? [],
        ...(num(height) !== undefined ? { height_cm: num(height) } : {}),
        ...(num(weight) !== undefined ? { weight_kg: num(weight) } : {}),
        ...(num(age) !== undefined ? { age: num(age) } : {}),
        ...(sex ? { sex } : {}),
        ...(activity ? { activity_level: activity } : {}),
        goal,
      });
    },
    onSuccess: () => {
      // step 1 of 2 done, continue to the dietary-preferences step
      // we keep justRegistered set until that final step so the gate doesnt bounce us
      router.replace('/(app)/onboarding-diet');
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Welcome', headerBackVisible: false }} />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <Text style={styles.step}>Step 1 of 2</Text>
        <Text style={styles.title}>Let&apos;s tailor your targets</Text>
        <Text style={styles.sub}>
          Tell us a bit about you and we&apos;ll suggest daily calorie and macro goals. You can skip
          any of this and set things up yourself.
        </Text>

        <Text style={styles.label}>My goal</Text>
        <View style={styles.chips}>
          {GOALS.map((g) => (
            <Chip key={g} label={GOAL_LABELS[g].en} selected={goal === g} onPress={() => setGoal(g)} />
          ))}
        </View>

        <Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="numeric" />
        <Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="numeric" />
        <Field label="Age" value={age} onChangeText={setAge} keyboardType="numeric" />

        <Text style={styles.label}>Sex (for the calorie formula)</Text>
        <View style={styles.chips}>
          {SEXES.map((s) => (
            <Chip key={s} label={SEX_LABELS[s].en} selected={sex === s} onPress={() => setSex(s)} />
          ))}
        </View>

        <Text style={styles.label}>Activity level</Text>
        <View style={styles.chips}>
          {ACTIVITIES.map((a) => (
            <Chip
              key={a}
              label={ACTIVITY_LABELS[a].en}
              selected={activity === a}
              onPress={() => setActivity(a)}
            />
          ))}
        </View>

        <View style={styles.recCard}>
          {rec ? (
            <>
              <Text style={styles.recTitle}>Recommended daily targets</Text>
              <Text style={styles.recBig}>{rec.kcal_per_day} kcal</Text>
              <Text style={styles.recMacros}>
                {rec.protein_per_day_g}g protein · {rec.carbs_per_day_g}g carbs · {rec.fat_per_day_g}g fat
              </Text>
            </>
          ) : (
            <Text style={styles.recEmpty}>
              Fill in weight, height, age, sex and activity to see a recommendation.
            </Text>
          )}
        </View>

        <Button
          label="Apply targets & continue"
          onPress={() => apply.mutate()}
          loading={apply.isPending}
          disabled={!rec}
        />
        <Button
          label="Skip this step"
          variant="secondary"
          onPress={() => router.replace('/(app)/onboarding-diet')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 24, gap: 14 },
  step: { fontSize: 12, fontWeight: '700', color: '#2b6cb0', textTransform: 'uppercase' },
  title: { fontSize: 24, fontWeight: '700', color: '#1a202c' },
  sub: { fontSize: 14, color: '#4a5568', lineHeight: 19 },
  label: { fontSize: 14, fontWeight: '600', color: '#2d3748', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recCard: {
    backgroundColor: '#ebf8ff',
    borderWidth: 1,
    borderColor: '#bee3f8',
    borderRadius: 12,
    padding: 16,
    gap: 4,
    marginTop: 4,
  },
  recTitle: { fontSize: 12, fontWeight: '700', color: '#2b6cb0', textTransform: 'uppercase' },
  recBig: { fontSize: 26, fontWeight: '800', color: '#1a202c' },
  recMacros: { fontSize: 13, color: '#4a5568' },
  recEmpty: { fontSize: 13, color: '#4a5568' },
});
