import {
  ALLERGEN_LABELS,
  COOKING_MEDIUM_LABELS,
  COOKING_METHOD_LABELS,
  evaluateItem,
  type Allergen,
  type MenuItem,
  type MenuItemMacros,
} from '@app/shared';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiCached } from '../api/cached';
import { api, type Meal } from '../api/client';
import { consumedAtFor, dayLabel, localDateISO } from '../dateUtil';
import { useDietProfile } from '../stores/diet';
import { Button } from './Button';
import { Chip } from './Chip';
import { Field } from './Field';
import { VerdictBadge } from './VerdictBadge';

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

interface Props {
  visible: boolean;
  item: MenuItem;
  venueId: string;
  // effective macros from evaluateItem, includes cooking adjustment
  effective: MenuItemMacros | undefined;
  onClose: () => void;
}

function defaultMeal(): Meal {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

export function EatThisModal({ visible, item, venueId, effective, onClose }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const profile = useDietProfile((s) => s.profile);

  const [date, setDate] = useState<Date>(new Date());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [servings, setServings] = useState('1');
  const [meal, setMeal] = useState<Meal>(defaultMeal());
  const [alsoCheckIn, setAlsoCheckIn] = useState(true);

  useEffect(() => {
    if (visible) {
      setDate(new Date());
      setServings('1');
      setMeal(defaultMeal());
      setAlsoCheckIn(true);
    }
  }, [visible]);

  const name = item.name.en ?? item.name.el ?? '';
  const verdict = profile ? evaluateItem(item, profile) : null;

  const create = useMutation({
    mutationFn: async () => {
      const s = Number(servings.replace(',', '.'));
      const factor = Number.isFinite(s) && s > 0 ? s : 1;
      const consumed_at = consumedAtFor(date);

      const foodPromise = api.createFoodEntry({
        consumed_at,
        meal,
        servings: factor,
        menu_item_id: item.id,
        venue_id: venueId,
        name,
        ...(effective?.kcal !== undefined ? { kcal: effective.kcal } : {}),
        ...(effective?.carbs_g !== undefined ? { carbs_g: effective.carbs_g } : {}),
        ...(effective?.sugar_g !== undefined ? { sugar_g: effective.sugar_g } : {}),
        ...(effective?.sodium_mg !== undefined ? { sodium_mg: effective.sodium_mg } : {}),
        ...(effective?.fat_g !== undefined ? { fat_g: effective.fat_g } : {}),
        ...(effective?.sat_fat_g !== undefined ? { sat_fat_g: effective.sat_fat_g } : {}),
        ...(effective?.protein_g !== undefined ? { protein_g: effective.protein_g } : {}),
        ...(item.allergens.length > 0 ? { allergens: item.allergens } : {}),
      });

      let checkInPromise: Promise<unknown> = Promise.resolve();
      if (alsoCheckIn && profile) {
        const v = evaluateItem(item, profile);
        let coords: { lat?: number; lng?: number } = {};
        try {
          const { status } = await Location.getForegroundPermissionsAsync();
          if (status === 'granted') {
            const loc = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
          }
        } catch {
          /* no-op */
        }
        checkInPromise = apiCached.submitCheckIn({
          venue_id: venueId,
          occurred_at: consumed_at,
          ...coords,
          verdict: v.level,
          verdict_reasons: v.reasons.map((r) => ({ item_id: item.id, ...r })),
          consumed_item_ids: [item.id],
        });
      }
      await Promise.all([foodPromise, checkInPromise]);
    },
    onSuccess: () => {
      const target = localDateISO(date);
      const today = localDateISO();
      void queryClient.invalidateQueries({ queryKey: ['food-summary', target] });
      void queryClient.invalidateQueries({ queryKey: ['food-entries', target] });
      if (today !== target) {
        void queryClient.invalidateQueries({ queryKey: ['food-summary', today] });
        void queryClient.invalidateQueries({ queryKey: ['food-entries', today] });
      }
      void queryClient.invalidateQueries({ queryKey: ['check-ins'] });
      void queryClient.invalidateQueries({ queryKey: ['venue', venueId, 'orders'] });
      Alert.alert(t('today.added'));
      onClose();
    },
    onError: (err: Error) => Alert.alert(t('errors.unexpected'), err.message),
  });

  function onPickerChange(_: DateTimePickerEvent, picked?: Date) {
    setPickerOpen(false);
    if (picked) setDate(picked);
  }

  const servingsNum = Number(servings.replace(',', '.')) || 1;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <ScrollView contentContainerStyle={styles.inner}>
          <Text style={styles.title}>{t('today.eatThisTitle')}</Text>

          {item.image_url ? (
            <Image source={{ uri: item.image_url }} style={styles.image} resizeMode="cover" />
          ) : null}

          <View style={styles.headerRow}>
            <Text style={styles.dish}>{name}</Text>
            {verdict ? <VerdictBadge level={verdict.level} /> : null}
          </View>

          {item.cooking_method ? (
            <View style={styles.cookingRow}>
              <Text style={styles.cookingText}>{COOKING_METHOD_LABELS[item.cooking_method].en}</Text>
              {item.cooking_medium && item.cooking_medium !== 'none' ? (
                <>
                  <Text style={styles.cookingDot}>·</Text>
                  <Text style={styles.cookingText}>{COOKING_MEDIUM_LABELS[item.cooking_medium].en}</Text>
                </>
              ) : null}
            </View>
          ) : null}

          {item.allergens.length > 0 && item.allergens_declared ? (
            <Text style={styles.metaLine}>
              Allergens: {item.allergens.map((a) => ALLERGEN_LABELS[a as Allergen].en).join(' · ')}
            </Text>
          ) : null}
          {item.ingredients.length > 0 ? (
            <Text style={styles.metaLine}>Ingredients: {item.ingredients.join(', ')}</Text>
          ) : null}

          <Text style={styles.fieldLabel}>Date</Text>
          <Pressable onPress={() => setPickerOpen(true)} style={styles.dateBtn}>
            <Text style={styles.dateBtnText}>{dayLabel(date)}</Text>
            <Text style={styles.dateBtnSub}>{localDateISO(date)} · tap to change</Text>
          </Pressable>
          {pickerOpen ? (
            <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={onPickerChange}
            />
          ) : null}

          <Text style={styles.fieldLabel}>{t('today.meal')}</Text>
          <View style={styles.chipRow}>
            {MEALS.map((m) => (
              <Chip key={m} label={t(`today.${m}`)} selected={meal === m} onPress={() => setMeal(m)} />
            ))}
          </View>

          <Field
            label={t('today.servings')}
            value={servings}
            onChangeText={setServings}
            keyboardType="numeric"
          />

          {effective ? <MacroPreview effective={effective} servings={servingsNum} /> : null}

          <View style={styles.checkInRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.checkInLabel}>Also log a visit here</Text>
              <Text style={styles.checkInHint}>
                Adds this restaurant to your Visit history with this dish&apos;s verdict.
              </Text>
            </View>
            <Switch value={alsoCheckIn} onValueChange={setAlsoCheckIn} />
          </View>

          <Button label={t('common.save')} onPress={() => create.mutate()} loading={create.isPending} />
          <Button label={t('common.cancel')} variant="secondary" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function MacroPreview({
  effective,
  servings,
}: {
  effective: MenuItemMacros;
  servings: number;
}) {
  const fields: Array<{ key: keyof MenuItemMacros; label: string; unit: string }> = [
    { key: 'kcal', label: 'Calories', unit: '' },
    { key: 'carbs_g', label: 'Carbs', unit: 'g' },
    { key: 'sugar_g', label: 'Sugar', unit: 'g' },
    { key: 'sodium_mg', label: 'Sodium', unit: 'mg' },
    { key: 'fat_g', label: 'Fat', unit: 'g' },
    { key: 'sat_fat_g', label: 'Sat fat', unit: 'g' },
    { key: 'protein_g', label: 'Protein', unit: 'g' },
  ];
  const present = fields.filter((f) => effective[f.key] !== undefined);
  if (present.length === 0) return null;
  return (
    <View style={styles.macros}>
      <View style={styles.macrosHeader}>
        <Text style={styles.macroColLabel} />
        <Text style={styles.macroColHead}>Per serving</Text>
        <Text style={styles.macroColHead}>×{servings}</Text>
      </View>
      {present.map((f) => {
        const per = effective[f.key] as number;
        const total = per * servings;
        return (
          <View key={String(f.key)} style={styles.macroRow}>
            <Text style={styles.macroColLabel}>{f.label}</Text>
            <Text style={styles.macroCol}>
              {round1(per)}
              {f.unit ? ' ' + f.unit : ''}
            </Text>
            <Text style={[styles.macroCol, styles.macroTotal]}>
              {round1(total)}
              {f.unit ? ' ' + f.unit : ''}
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
  inner: { padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  image: { width: '100%', height: 160, borderRadius: 10, backgroundColor: '#edf2f7' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dish: { fontSize: 17, fontWeight: '700', color: '#1a202c', flex: 1 },
  cookingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#ebf4ff',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  cookingText: { fontSize: 12, color: '#2c5282', fontWeight: '500' },
  cookingDot: { fontSize: 12, color: '#a0aec0' },
  metaLine: { fontSize: 12, color: '#4a5568', lineHeight: 16 },
  fieldLabel: { fontSize: 14, fontWeight: '500', color: '#2d3748', marginTop: 4 },
  dateBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  dateBtnText: { fontSize: 16, color: '#1a202c', fontWeight: '600' },
  dateBtnSub: { fontSize: 11, color: '#718096' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  macros: {
    backgroundColor: '#f7fafc',
    borderRadius: 8,
    padding: 12,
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
  checkInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
  },
  checkInLabel: { fontSize: 14, fontWeight: '500', color: '#1a202c' },
  checkInHint: { fontSize: 12, color: '#718096', marginTop: 2 },
});
