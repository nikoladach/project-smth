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
  type Allergen,
  type Condition,
  type CookingMedium,
  type CookingMethod,
  type DietProfile,
} from '@app/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api/client';
import { useAuth } from '../../src/stores/auth';
import { useDietProfile } from '../../src/stores/diet';
import { Button } from '../../src/ui/Button';
import { builtinConditionDetail, customConditionDetail } from '../../src/ui/conditionInfo';
import { SearchableChips } from '../../src/ui/SearchableChips';

const lang = 'en' as const;

function toggle<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

export default function OnboardingDiet() {
  const router = useRouter();
  const uid = useAuth((s) => s.user?.id);
  const clearOnboarding = useAuth((s) => s.clearOnboarding);
  const setStoredProfile = useDietProfile((s) => s.set);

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
  const [customConditionIds, setCustomConditionIds] = useState<string[]>([]);
  const [customAllergenIds, setCustomAllergenIds] = useState<string[]>([]);
  const [avoidMethods, setAvoidMethods] = useState<CookingMethod[]>([]);
  const [avoidMedia, setAvoidMedia] = useState<CookingMedium[]>([]);

  function finish() {
    clearOnboarding();
    router.replace('/(app)');
  }

  const save = useMutation({
    mutationFn: async () => {
      // merge onto whatever step 1 may have already written (stats + day targets) so we dont clobber it
      let current: Awaited<ReturnType<typeof api.getDiet>> | null = null;
      try {
        current = await api.getDiet();
      } catch {
        current = null;
      }
      const updated = await api.putDiet({
        allergens,
        conditions,
        limits: current?.limits ?? {},
        limit_mode: current?.limit_mode ?? 'hard',
        custom_condition_ids: customConditionIds,
        custom_allergen_ids: customAllergenIds,
        avoid_cooking_methods: avoidMethods,
        avoid_cooking_media: avoidMedia,
        ...(current?.height_cm != null ? { height_cm: current.height_cm } : {}),
        ...(current?.weight_kg != null ? { weight_kg: current.weight_kg } : {}),
        ...(current?.age != null ? { age: current.age } : {}),
        ...(current?.sex ? { sex: current.sex } : {}),
        ...(current?.activity_level ? { activity_level: current.activity_level } : {}),
        ...(current?.goal ? { goal: current.goal } : {}),
      });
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
      finish();
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Your dietary needs', headerBackVisible: false }} />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <Text style={styles.step}>Step 2 of 2</Text>
        <Text style={styles.title}>What should we watch for?</Text>
        <Text style={styles.sub}>
          Tell us your allergens and medical conditions so we can flag unsafe dishes. You can change
          any of this later in your profile, or skip for now.
        </Text>

        <Section title="Allergens">
          <SearchableChips
            placeholder="Search allergens…"
            options={[
              ...ALLERGENS.map((a) => ({ value: a, label: ALLERGEN_LABELS[a][lang] })),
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

        <Section title="Medical conditions">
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
              if ((CONDITIONS as readonly string[]).includes(v))
                return builtinConditionDetail(v as Condition);
              const it = customConditions.data?.items.find((c) => c.id === v);
              return it ? customConditionDetail(it) : null;
            }}
          />
        </Section>

        <Section title="Avoid cooking methods">
          <SearchableChips
            placeholder="Search cooking methods…"
            options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
            selected={avoidMethods}
            onToggle={(v) => setAvoidMethods((prev) => toggle(prev, v as CookingMethod))}
          />
        </Section>

        <Section title="Avoid food cooked in">
          <SearchableChips
            placeholder="Search oils and fats…"
            options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
            selected={avoidMedia}
            onToggle={(v) => setAvoidMedia((prev) => toggle(prev, v as CookingMedium))}
          />
        </Section>

        <Button label="Save & finish" onPress={() => save.mutate()} loading={save.isPending} />
        <Button label="Skip for now" variant="secondary" onPress={finish} disabled={save.isPending} />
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
  inner: { padding: 24, gap: 18 },
  step: { fontSize: 12, fontWeight: '700', color: '#2b6cb0', textTransform: 'uppercase' },
  title: { fontSize: 24, fontWeight: '700', color: '#1a202c' },
  sub: { fontSize: 14, color: '#4a5568', lineHeight: 19 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#1a202c' },
});
