import {
  COOKING_MEDIA,
  COOKING_MEDIUM_LABELS,
  COOKING_METHODS,
  COOKING_METHOD_LABELS,
  cookingAdjustment,
  type CookingMedium,
  type CookingMethod,
} from '@app/shared';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type Meal } from '../api/client';
import { consumedAtFor, dayLabel, localDateISO } from '../dateUtil';
import { Button } from './Button';
import { Chip } from './Chip';
import { Field } from './Field';

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function defaultMeal(): Meal {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

function parseNum(s: string): number | undefined {
  const n = Number(s.replace(',', '.'));
  return s.length === 0 || Number.isNaN(n) ? undefined : n;
}

function atwaterKcal(carbs: number, protein: number, fat: number): number {
  return Math.round(carbs * 4 + protein * 4 + fat * 9);
}

interface Props {
  visible: boolean;
  onClose: () => void;
  // day this entry belongs to, defaults to today
  defaultDate?: Date;
}

export function QuickAddModal({ visible, onClose, defaultDate }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // date for the entry, defaults to caller-provided day (e.g. the day the Today screen is currently browsing) or today if absent
  // editable so the user can also log items eaten in the past or plan future ones
  const [date, setDate] = useState<Date>(defaultDate ?? new Date());
  const [pickerOpen, setPickerOpen] = useState(false);

  // when the modal re-opens with a different defaultDate, re-sync
  useEffect(() => {
    if (visible) setDate(defaultDate ?? new Date());
  }, [visible, defaultDate]);

  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [meal, setMeal] = useState<Meal>(defaultMeal());
  const [servings, setServings] = useState('1');
  const [method, setMethod] = useState<CookingMethod | null>(null);
  const [medium, setMedium] = useState<CookingMedium | null>(null);
  const [carbs, setCarbs] = useState('');
  const [sugar, setSugar] = useState('');
  const [sodium, setSodium] = useState('');
  const [fat, setFat] = useState('');
  const [satFat, setSatFat] = useState('');
  const [protein, setProtein] = useState('');

  const trimmedImage = imageUrl.trim();
  const validImage = /^https?:\/\//.test(trimmedImage);

  const derived = useMemo(() => {
    const rawCarbs = parseNum(carbs) ?? 0;
    const rawProtein = parseNum(protein) ?? 0;
    const rawFat = parseNum(fat) ?? 0;
    const rawSatFat = parseNum(satFat) ?? 0;
    const baseKcal = atwaterKcal(rawCarbs, rawProtein, rawFat);
    const adj = cookingAdjustment(method ?? undefined, medium ?? undefined);
    return {
      kcal: baseKcal + adj.kcal,
      fat: rawFat + adj.fat_g,
      sat_fat: rawSatFat + adj.sat_fat_g,
      base_kcal: baseKcal,
      cooking_kcal: adj.kcal,
      cooking_fat: adj.fat_g,
      cooking_sat_fat: adj.sat_fat_g,
    };
  }, [carbs, protein, fat, satFat, method, medium]);

  const create = useMutation({
    mutationFn: () => {
      const s = parseNum(servings) ?? 1;
      const rawCarbs = parseNum(carbs);
      const rawSugar = parseNum(sugar);
      const rawSodium = parseNum(sodium);
      const rawProtein = parseNum(protein);
      return api.createFoodEntry({
        consumed_at: consumedAtFor(date),
        meal,
        servings: s,
        name: name.trim(),
        kcal: derived.kcal,
        fat_g: derived.fat,
        sat_fat_g: derived.sat_fat,
        ...(rawCarbs !== undefined && { carbs_g: rawCarbs }),
        ...(rawSugar !== undefined && { sugar_g: rawSugar }),
        ...(rawSodium !== undefined && { sodium_mg: rawSodium }),
        ...(rawProtein !== undefined && { protein_g: rawProtein }),
        ...(method ? { cooking_method: method } : {}),
        ...(medium ? { cooking_medium: medium } : {}),
        ...(validImage ? { image_url: trimmedImage } : {}),
      });
    },
    onSuccess: () => {
      const targetDay = localDateISO(date);
      void queryClient.invalidateQueries({ queryKey: ['food-summary', targetDay] });
      void queryClient.invalidateQueries({ queryKey: ['food-entries', targetDay] });
      // also invalidate "today" key in case the entry is for today
      const today = localDateISO();
      if (today !== targetDay) {
        void queryClient.invalidateQueries({ queryKey: ['food-summary', today] });
        void queryClient.invalidateQueries({ queryKey: ['food-entries', today] });
      }
      reset();
      onClose();
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  function reset() {
    setName('');
    setImageUrl('');
    setMethod(null);
    setMedium(null);
    setCarbs('');
    setSugar('');
    setSodium('');
    setFat('');
    setSatFat('');
    setProtein('');
    setServings('1');
  }

  function onPickerChange(_: DateTimePickerEvent, picked?: Date) {
    setPickerOpen(false);
    if (picked) setDate(picked);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <ScrollView contentContainerStyle={styles.inner}>
          <Text style={styles.title}>{t('today.addCustomTitle')}</Text>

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

          <Field label="Name" value={name} onChangeText={setName} />
          <Field
            label="Image URL (optional)"
            value={imageUrl}
            onChangeText={setImageUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://…"
          />
          {validImage ? (
            <Image source={{ uri: trimmedImage }} style={styles.preview} resizeMode="cover" />
          ) : null}

          <Text style={styles.sectionTitle}>{t('today.meal')}</Text>
          <View style={styles.chipRow}>
            {MEALS.map((m) => (
              <Chip key={m} label={t(`today.${m}`)} selected={meal === m} onPress={() => setMeal(m)} />
            ))}
          </View>

          <Field label={t('today.servings')} value={servings} onChangeText={setServings} keyboardType="numeric" />

          <Text style={styles.sectionTitle}>Cooking method</Text>
          <View style={styles.chipRow}>
            {COOKING_METHODS.map((m) => (
              <Chip
                key={m}
                label={COOKING_METHOD_LABELS[m].en}
                selected={method === m}
                onPress={() => setMethod((cur) => (cur === m ? null : m))}
              />
            ))}
          </View>

          <Text style={styles.sectionTitle}>Cooked in</Text>
          <View style={styles.chipRow}>
            {COOKING_MEDIA.map((m) => (
              <Chip
                key={m}
                label={COOKING_MEDIUM_LABELS[m].en}
                selected={medium === m}
                onPress={() => setMedium((cur) => (cur === m ? null : m))}
              />
            ))}
          </View>

          <Text style={styles.sectionTitle}>Macros (raw ingredients)</Text>
          <Text style={styles.hint}>
            Enter the raw values per serving. Calories are computed automatically from your macros
            plus the cooking adjustment.
          </Text>
          <Field label={t('breakdown.carbs')} value={carbs} onChangeText={setCarbs} keyboardType="numeric" />
          <Field label={t('breakdown.sugar')} value={sugar} onChangeText={setSugar} keyboardType="numeric" />
          <Field label={t('breakdown.sodium')} value={sodium} onChangeText={setSodium} keyboardType="numeric" />
          <Field label={t('breakdown.fat')} value={fat} onChangeText={setFat} keyboardType="numeric" />
          <Field label={t('breakdown.satFat')} value={satFat} onChangeText={setSatFat} keyboardType="numeric" />
          <Field label={t('breakdown.protein')} value={protein} onChangeText={setProtein} keyboardType="numeric" />

          <View style={styles.derived}>
            <Text style={styles.derivedTitle}>Calculated calories</Text>
            <View style={styles.derivedRow}>
              <Text style={styles.derivedLabel}>Base (macros × Atwater)</Text>
              <Text style={styles.derivedValue}>{derived.base_kcal} kcal</Text>
            </View>
            {derived.cooking_kcal > 0 ? (
              <View style={styles.derivedRow}>
                <Text style={styles.derivedLabel}>From cooking</Text>
                <Text style={[styles.derivedValue, styles.derivedCooking]}>
                  +{derived.cooking_kcal} kcal · +{derived.cooking_fat}g fat (+{derived.cooking_sat_fat}g sat)
                </Text>
              </View>
            ) : null}
            <View style={[styles.derivedRow, styles.derivedTotalRow]}>
              <Text style={styles.derivedTotalLabel}>Total per serving</Text>
              <Text style={styles.derivedTotalValue}>{derived.kcal} kcal</Text>
            </View>
          </View>

          <Button
            label={t('common.save')}
            onPress={() => create.mutate()}
            loading={create.isPending}
            disabled={name.trim().length === 0}
          />
          <Button label={t('common.cancel')} variant="secondary" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  fieldLabel: { fontSize: 14, fontWeight: '500', color: '#2d3748' },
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
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#1a202c', marginTop: 4 },
  hint: { fontSize: 12, color: '#718096', marginTop: -4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { width: '100%', height: 140, borderRadius: 8, backgroundColor: '#edf2f7' },
  derived: {
    backgroundColor: '#f7fafc',
    borderRadius: 8,
    padding: 14,
    gap: 6,
  },
  derivedTitle: { fontSize: 13, fontWeight: '700', color: '#1a202c', marginBottom: 2 },
  derivedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  derivedLabel: { fontSize: 12, color: '#4a5568' },
  derivedValue: { fontSize: 12, color: '#1a202c' },
  derivedCooking: { color: '#dd6b20' },
  derivedTotalRow: { borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 6, marginTop: 2 },
  derivedTotalLabel: { fontSize: 13, fontWeight: '700', color: '#1a202c' },
  derivedTotalValue: { fontSize: 15, fontWeight: '700', color: '#1a202c' },
});
