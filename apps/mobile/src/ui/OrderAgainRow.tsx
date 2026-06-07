import { evaluateItem } from '@app/shared';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { foodEntryToMenuItem } from '../api/adapters';
import type { FoodEntryDto } from '../api/client';
import { useDietProfile } from '../stores/diet';
import { EatThisModal } from './EatThisModal';
import { VerdictBadge } from './VerdictBadge';

interface Props {
  entry: FoodEntryDto;
  // optional override venue id, when shown on a venue page we already know it
  venueIdOverride?: string;
}

// a previously-logged food entry, rendered as an expandable card, tap to see macros + ingredients
// "Order again" opens the Add-to-today modal pre-filled with this entry's snapshot
export function OrderAgainRow({ entry, venueIdOverride }: Props) {
  const profile = useDietProfile((s) => s.profile);
  const [expanded, setExpanded] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);

  const synthetic = foodEntryToMenuItem(entry);
  const verdict = profile ? evaluateItem(synthetic, profile) : null;
  const totalKcal = entry.kcal !== null ? Math.round(entry.kcal * entry.servings) : null;
  const venueId = venueIdOverride ?? entry.venue_id ?? null;

  const when = new Date(entry.consumed_at);

  return (
    <Pressable onPress={() => setExpanded((e) => !e)} style={styles.row}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>
            {entry.servings !== 1 ? `${entry.servings}× ` : ''}
            {entry.name}
          </Text>
          <Text style={styles.meta}>
            {when.toLocaleString([], {
              dateStyle: 'short',
              timeStyle: 'short',
            })}{' '}
            · {entry.meal}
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
            <Text style={styles.metaLine}>Allergens: {entry.allergens.join(' · ')}</Text>
          ) : null}
          <Macros entry={entry} />
          {venueId ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                setOrderOpen(true);
              }}
              style={({ pressed }) => [styles.orderBtn, pressed && styles.orderBtnPressed]}
            >
              <Text style={styles.orderBtnText}>Order again</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {venueId ? (
        <EatThisModal
          visible={orderOpen}
          item={synthetic}
          venueId={venueId}
          effective={synthetic.macros}
          onClose={() => setOrderOpen(false)}
        />
      ) : null}
    </Pressable>
  );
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
  row: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    elevation: 1,
    marginBottom: 6,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  meta: { fontSize: 12, color: '#718096', marginTop: 2 },
  expanded: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#edf2f7' },
  image: { width: '100%', height: 120, borderRadius: 6, backgroundColor: '#edf2f7' },
  metaLine: { fontSize: 12, color: '#4a5568' },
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
  orderBtn: {
    backgroundColor: '#2b6cb0',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  orderBtnPressed: { opacity: 0.85 },
  orderBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
