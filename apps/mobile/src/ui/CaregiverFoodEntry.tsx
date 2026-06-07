import {
  DietProfileSchema,
  evaluateItem,
  type DietProfile,
  type Reason,
} from '@app/shared';
import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { foodEntryToMenuItem } from '../api/adapters';
import type { CaregiverDietSummary, FoodEntryDto } from '../api/client';
import { VerdictBadge } from './VerdictBadge';

// read-only food entry card for caregivers, shows summary and tap to expand for photo, macros, ingredients and (if we have the sharer's diet) the verdict with the specific reasons it flagged
export function CaregiverFoodEntry({
  entry,
  dietSummary,
}: {
  entry: FoodEntryDto;
  dietSummary?: CaregiverDietSummary | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const totalKcal = entry.kcal !== null ? Math.round(entry.kcal * entry.servings) : null;

  // project the caregiver-shaped DietSummary into the engine-shaped DietProfile and evaluate this entry against it
  const profile: DietProfile | null = useMemo(() => {
    if (!dietSummary) return null;
    return DietProfileSchema.parse({
      allergens: dietSummary.allergens,
      conditions: dietSummary.conditions,
      limits: dietSummary.limits,
      limit_mode: dietSummary.limit_mode,
      avoid_cooking_methods: dietSummary.avoid_cooking_methods,
      avoid_cooking_media: dietSummary.avoid_cooking_media,
      custom_conditions: dietSummary.custom_conditions.map((c) => ({
        id: c.id,
        name: c.name,
        limits: c.limits,
        banned_ingredients: c.banned_ingredients,
        banned_allergen_aliases: c.banned_allergen_aliases,
        banned_cooking_methods: c.banned_cooking_methods,
        banned_cooking_media: c.banned_cooking_media,
        status: 'approved',
      })),
      custom_allergens: dietSummary.custom_allergens.map((a) => ({
        id: a.id,
        name: a.name,
        status: 'approved',
      })),
    });
  }, [dietSummary]);

  const verdict = profile ? evaluateItem(foodEntryToMenuItem(entry), profile) : null;
  const when = new Date(entry.consumed_at);

  return (
    <Pressable onPress={() => setExpanded((e) => !e)} style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>
            {entry.servings !== 1 ? `${entry.servings}× ` : ''}
            {entry.name}
          </Text>
          <Text style={styles.meta}>
            {when.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} · {entry.meal}
            {totalKcal !== null ? ` · ${totalKcal} kcal` : ''}
          </Text>
        </View>
        {verdict ? <VerdictBadge level={verdict.level} /> : null}
      </View>

      {expanded ? (
        <View style={styles.expanded}>
          {entry.image_url ? (
            <Image source={{ uri: entry.image_url }} style={styles.image} resizeMode="cover" />
          ) : null}
          {entry.allergens.length > 0 ? (
            <Text style={styles.metaLine}>Allergens declared: {entry.allergens.join(' · ')}</Text>
          ) : null}
          {entry.venue_name ? (
            <Text style={styles.metaLine}>From: {entry.venue_name}</Text>
          ) : null}
          {verdict && verdict.reasons.length > 0 ? (
            <View style={styles.reasons}>
              {verdict.reasons.map((r, i) => (
                <Text key={i} style={styles.reasonRow}>
                  • {formatReason(r)}
                </Text>
              ))}
            </View>
          ) : null}
          <Macros entry={entry} />
        </View>
      ) : null}
    </Pressable>
  );
}

function formatReason(r: Reason): string {
  switch (r.kind) {
    case 'allergen_match':
      return `Contains allergen: ${r.allergen}`;
    case 'allergen_undeclared':
      return 'Allergens were not declared';
    case 'limit_breach':
      return `Exceeds ${r.field} limit (${Math.round(r.value)} > ${Math.round(r.limit)})`;
    case 'limit_unknown':
      return `Unknown amount of ${r.field}`;
    case 'pku_ingredient':
      return `Contains ${r.ingredient} (PKU)`;
    case 'banned_ingredient':
      return `Contains ${r.ingredient} (banned by ${r.condition.name})`;
    case 'custom_allergen_match':
      return `Contains custom allergen "${r.allergen}"`;
    case 'cooking_method_banned':
      return `Cooking method "${r.method.replace('_', ' ')}" is on avoid list`;
    case 'cooking_medium_banned':
      return `Cooked in ${r.medium.replace('_', ' ')} — on avoid list`;
    case 'unverified_source':
      return 'Unverified source';
    default:
      return '';
  }
}

function Macros({ entry }: { entry: FoodEntryDto }) {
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
  if (present.length === 0) return <Text style={styles.metaLine}>No macros recorded</Text>;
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
            <Text style={styles.macroCol}>
              {Math.round(per * 10) / 10}
              {f.unit ? ' ' + f.unit : ''}
            </Text>
            <Text style={[styles.macroCol, styles.macroTotal]}>
              {Math.round(total * 10) / 10}
              {f.unit ? ' ' + f.unit : ''}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    elevation: 1,
    marginBottom: 6,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  meta: { fontSize: 12, color: '#718096', marginTop: 2 },
  expanded: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#edf2f7' },
  image: { width: '100%', height: 120, borderRadius: 6, backgroundColor: '#edf2f7' },
  metaLine: { fontSize: 12, color: '#4a5568' },
  reasons: { gap: 2 },
  reasonRow: { fontSize: 12, color: '#9b2c2c' },
  macros: { gap: 2 },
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
});
