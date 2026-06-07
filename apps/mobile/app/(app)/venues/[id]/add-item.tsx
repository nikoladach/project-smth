import {
  ALLERGENS,
  ALLERGEN_LABELS,
  COOKING_MEDIA,
  COOKING_MEDIUM_LABELS,
  COOKING_METHODS,
  COOKING_METHOD_LABELS,
  type Allergen,
  type CookingMedium,
  type CookingMethod,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../../../src/api/client';
import { apiCached } from '../../../../src/api/cached';
import { Button } from '../../../../src/ui/Button';
import { Field } from '../../../../src/ui/Field';
import { IngredientInput } from '../../../../src/ui/IngredientInput';
import { SearchableChips } from '../../../../src/ui/SearchableChips';

function parseNumber(raw: string): number | undefined {
  const n = Number(raw.replace(',', '.'));
  return raw.length === 0 || Number.isNaN(n) ? undefined : n;
}

export default function AddMenuItem() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId?: string }>();
  const editing = !!itemId;

  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [allergensDeclared, setAllergensDeclared] = useState(false);
  const [method, setMethod] = useState<CookingMethod | null>(null);
  const [medium, setMedium] = useState<CookingMedium | null>(null);
  const [carbs, setCarbs] = useState('');
  const [sodium, setSodium] = useState('');
  const [kcal, setKcal] = useState('');
  const [sugar, setSugar] = useState('');
  const [fat, setFat] = useState('');
  const [satFat, setSatFat] = useState('');
  const [protein, setProtein] = useState('');

  const trimmedImage = imageUrl.trim();
  const validImage = /^https?:\/\//.test(trimmedImage);

  // when editing, load the existing item and prefill the form once
  const menu = useQuery({
    queryKey: ['venue', id, 'menu'],
    queryFn: () => apiCached.listMenuItems(id!),
    enabled: editing && !!id,
  });
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!editing || prefilled) return;
    const it = menu.data?.items.find((m) => m.id === itemId);
    if (!it) return;
    setPrefilled(true);
    setName(it.name_en ?? '');
    setImageUrl(it.image_url ?? '');
    setIngredients(it.ingredients);
    setAllergens(it.allergens);
    setAllergensDeclared(it.allergens_declared);
    setMethod((it.cooking_method as CookingMethod | null) ?? null);
    setMedium((it.cooking_medium as CookingMedium | null) ?? null);
    setCarbs(it.carbs_g !== null ? String(it.carbs_g) : '');
    setSodium(it.sodium_mg !== null ? String(it.sodium_mg) : '');
    setKcal(it.kcal !== null ? String(it.kcal) : '');
    setSugar(it.sugar_g !== null ? String(it.sugar_g) : '');
    setFat(it.fat_g !== null ? String(it.fat_g) : '');
    setSatFat(it.sat_fat_g !== null ? String(it.sat_fat_g) : '');
    setProtein(it.protein_g !== null ? String(it.protein_g) : '');
  }, [editing, prefilled, menu.data, itemId]);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name_en: name.trim(),
        ingredients,
        allergens,
        allergens_declared: allergensDeclared,
        ...(method ? { cooking_method: method } : {}),
        ...(medium ? { cooking_medium: medium } : {}),
        ...(validImage ? { image_url: trimmedImage } : {}),
        ...(parseNumber(carbs) !== undefined && { carbs_g: parseNumber(carbs) }),
        ...(parseNumber(sodium) !== undefined && { sodium_mg: parseNumber(sodium) }),
        ...(parseNumber(kcal) !== undefined && { kcal: parseNumber(kcal) }),
        ...(parseNumber(sugar) !== undefined && { sugar_g: parseNumber(sugar) }),
        ...(parseNumber(fat) !== undefined && { fat_g: parseNumber(fat) }),
        ...(parseNumber(satFat) !== undefined && { sat_fat_g: parseNumber(satFat) }),
        ...(parseNumber(protein) !== undefined && { protein_g: parseNumber(protein) }),
      };
      return editing ? api.updateMenuItem(itemId!, body) : api.createMenuItem(id!, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['venue', id, 'menu'] });
      router.back();
    },
    onError: (err: Error) => Alert.alert(t('errors.unexpected'), err.message),
  });

  const canSubmit = name.trim().length > 0;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: editing ? t('venue.editItem') : t('venue.addItem') }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <Field label="Name" value={name} onChangeText={setName} />

        <Field
          label="Image URL (optional)"
          value={imageUrl}
          onChangeText={setImageUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://…"
          hint="Paste a public URL (Wikimedia, Unsplash, your own upload)."
        />
        {validImage ? (
          <Image source={{ uri: trimmedImage }} style={styles.preview} resizeMode="cover" />
        ) : null}

        <IngredientInput
          label="Ingredients"
          values={ingredients}
          onChange={setIngredients}
          placeholder="Search or add an ingredient…"
        />

        <Text style={styles.sectionTitle}>{t('profile.allergens')}</Text>
        <SearchableChips
          placeholder="Search allergens…"
          options={ALLERGENS.map((a) => ({ value: a, label: ALLERGEN_LABELS[a].en }))}
          selected={allergens}
          onToggle={(v) =>
            setAllergens((prev) =>
              prev.includes(v as Allergen) ? prev.filter((x) => x !== v) : [...prev, v as Allergen],
            )
          }
        />

        <View style={styles.declared}>
          <View style={{ flex: 1 }}>
            <Text style={styles.declaredLabel}>All allergens declared</Text>
            <Text style={styles.declaredHint}>
              Only if you&apos;re certain there are no other allergens beyond those ticked above.
            </Text>
          </View>
          <Switch value={allergensDeclared} onValueChange={setAllergensDeclared} />
        </View>

        <Text style={styles.sectionTitle}>Cooking method</Text>
        <SearchableChips
          placeholder="Search cooking methods…"
          options={COOKING_METHODS.map((m) => ({ value: m, label: COOKING_METHOD_LABELS[m].en }))}
          selected={method ? [method] : []}
          onToggle={(v) => setMethod((cur) => (cur === v ? null : (v as CookingMethod)))}
        />

        <Text style={styles.sectionTitle}>Cooked in</Text>
        <SearchableChips
          placeholder="Search oils and fats…"
          options={COOKING_MEDIA.map((m) => ({ value: m, label: COOKING_MEDIUM_LABELS[m].en }))}
          selected={medium ? [medium] : []}
          onToggle={(v) => setMedium((cur) => (cur === v ? null : (v as CookingMedium)))}
        />

        <Text style={styles.sectionTitle}>Macros (raw ingredients)</Text>
        <Text style={styles.hint}>Enter raw values. The app adds cooking adjustments on top.</Text>
        <Field label={t('profile.carbs')} value={carbs} onChangeText={setCarbs} keyboardType="numeric" />
        <Field label={t('profile.sodium')} value={sodium} onChangeText={setSodium} keyboardType="numeric" />
        <Field label={t('profile.kcal')} value={kcal} onChangeText={setKcal} keyboardType="numeric" />
        <Field label={t('profile.sugar')} value={sugar} onChangeText={setSugar} keyboardType="numeric" />
        <Field label={t('breakdown.fat')} value={fat} onChangeText={setFat} keyboardType="numeric" />
        <Field label={t('breakdown.satFat')} value={satFat} onChangeText={setSatFat} keyboardType="numeric" />
        <Field label={t('breakdown.protein')} value={protein} onChangeText={setProtein} keyboardType="numeric" />

        <Button
          label={t('common.save')}
          onPress={() => save.mutate()}
          loading={save.isPending}
          disabled={!canSubmit}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 20, gap: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#1a202c' },
  hint: { fontSize: 12, color: '#718096', marginTop: -4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { width: '100%', height: 140, borderRadius: 8, backgroundColor: '#edf2f7' },
  declared: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
  },
  declaredLabel: { fontSize: 14, fontWeight: '500', color: '#1a202c' },
  declaredHint: { fontSize: 12, color: '#4a5568', marginTop: 4 },
});
