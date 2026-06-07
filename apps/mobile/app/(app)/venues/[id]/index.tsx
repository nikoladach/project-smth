import {
  ALLERGEN_LABELS,
  CONDITION_LABELS,
  COOKING_MEDIUM_LABELS,
  COOKING_METHOD_LABELS,
  evaluateItem,
  evaluateVenue,
  suggestAlternative,
  type Allergen,
  type Condition,
  type CookingMedium,
  type CookingMethod,
  type MenuItem,
  type MenuItemMacros,
  type Reason,
  type Verdict,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { toMenuItem } from '../../../../src/api/adapters';
import { api, type VenueDto } from '../../../../src/api/client';
import { apiCached } from '../../../../src/api/cached';
import { useAuth } from '../../../../src/stores/auth';
import { useDietProfile } from '../../../../src/stores/diet';
import { Button } from '../../../../src/ui/Button';
import { EatThisModal } from '../../../../src/ui/EatThisModal';
import { OrderAgainRow } from '../../../../src/ui/OrderAgainRow';
import { VerdictBadge } from '../../../../src/ui/VerdictBadge';
import { VERDICT_COLOR } from '../../../../src/ui/verdict';


// friendly labels for macro field names, used in reason rows
// we bypass i18n interpolation for these cuz i18next strips '_g'/'_mg' as plural suffixes
const MACRO_LABEL: Record<string, string> = {
  carbs_g: 'carbs',
  sodium_mg: 'sodium',
  kcal: 'calories',
  sugar_g: 'sugar',
  fat_g: 'fat',
  sat_fat_g: 'saturated fat',
  protein_g: 'protein',
};
const MACRO_UNIT: Record<string, string> = {
  carbs_g: 'g',
  sodium_mg: 'mg',
  kcal: '',
  sugar_g: 'g',
  fat_g: 'g',
  sat_fat_g: 'g',
  protein_g: 'g',
};

function displayName(item: MenuItem): string {
  return item.name.en ?? '—';
}

export default function VenueDetail() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();

  const role = useAuth((s) => s.user?.role);
  const uid = useAuth((s) => s.user?.id);
  const profile = useDietProfile((s) => s.profile);
  const loadDiet = useDietProfile((s) => s.load);
  useEffect(() => {
    void loadDiet();
  }, [loadDiet]);

  // the list that brought us here (admin "All venues", restaurant "My venues", or the map) already holds the full venue
  // seed from it so the screen renders immediately and stays viewable even if the fresh per-venue fetch fails on a flaky connection
  // otherwise a transient miss looks like "Something went wrong"
  const seedVenue = useMemo<VenueDto | undefined>(() => {
    if (!id) return undefined;
    for (const [, data] of queryClient.getQueriesData<{ venues: VenueDto[] }>({})) {
      const found = data?.venues?.find((v) => v.id === id);
      if (found) return found;
    }
    return undefined;
  }, [id, queryClient]);

  const venue = useQuery({
    queryKey: ['venue', id],
    queryFn: () => apiCached.getVenue(id!),
    enabled: !!id,
    retry: 2,
    ...(seedVenue ? { placeholderData: seedVenue } : {}),
  });
  const menu = useQuery({
    queryKey: ['venue', id, 'menu'],
    queryFn: () => apiCached.listMenuItems(id!),
    enabled: !!id,
    retry: 2,
  });
  const orders = useQuery({
    queryKey: ['venue', id, 'orders'],
    queryFn: () => api.listFoodEntries({ venue_id: id! }),
    enabled: !!id,
  });

  const items = (menu.data?.items ?? []).map(toMenuItem);

  const checkIn = useMutation({
    mutationFn: async () => {
      if (!profile || !venue.data) throw new Error('not_ready');
      const v = evaluateVenue(items, profile);
      const reasons = items.flatMap((item) => {
        const r = evaluateItem(item, profile);
        return r.reasons.map((reason) => ({ item_id: item.id, ...reason }));
      });
      let coords: { lat?: number; lng?: number } = {};
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
        }
      } catch {
        /* no-op */
      }
      return apiCached.submitCheckIn({
        venue_id: venue.data.id,
        occurred_at: new Date().toISOString(),
        ...coords,
        verdict: v.level,
        verdict_reasons: reasons,
      });
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['check-ins'] });
      Alert.alert(res.status === 'sent' ? t('checkin.sent') : t('checkin.queued'));
    },
    onError: (err: Error) => Alert.alert(t('errors.unexpected'), err.message),
  });

  if (venue.isLoading || menu.isLoading || !profile) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  if (!venue.data) {
    const detail =
      venue.error instanceof Error ? venue.error.message : t('venue.loadFailedHint');
    return (
      <SafeAreaView style={styles.center}>
        <Stack.Screen options={{ title: t('venue.title') }} />
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>{t('errors.unexpected')}</Text>
          <Text style={styles.errorDetail}>{detail}</Text>
          <Button
            label={t('common.retry')}
            onPress={() => {
              void venue.refetch();
              void menu.refetch();
            }}
            loading={venue.isFetching}
          />
        </View>
      </SafeAreaView>
    );
  }

  const venueVerdict = evaluateVenue(items, profile);
  const venueName = venue.data.name ?? '—';
  // admins and the venues owner manage the venue (add/edit food, edit details), they dont get the consumer actions ("I'm here" / "I ate this")
  const isManager =
    role === 'admin' || (!!venue.data.submitted_by && venue.data.submitted_by === uid);

  function confirmCheckIn() {
    Alert.alert(t('checkin.confirmTitle'), t('checkin.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('checkin.button'), onPress: () => checkIn.mutate() },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: venueName }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{venueName}</Text>
            <VerdictBadge level={venueVerdict.level} />
          </View>
          <Text style={styles.subtitle}>
            {t(`kind.${venue.data.kind}`)}
            {venue.data.address ? ` · ${venue.data.address}` : ''}
          </Text>
        </View>

        {isManager ? (
          <Button
            label={t('venue.editVenue')}
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/(app)/venues/[id]/edit', params: { id: id! } })
            }
          />
        ) : (
          <Button label={t('checkin.button')} onPress={confirmCheckIn} loading={checkIn.isPending} />
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('venue.menu')}</Text>
            {isManager ? (
              <Button
                label={t('venue.addItem')}
                variant="secondary"
                onPress={() =>
                  router.push({ pathname: '/(app)/venues/[id]/add-item', params: { id: id! } })
                }
              />
            ) : null}
          </View>

          {items.length === 0 ? (
            <Text style={styles.empty}>{t('venue.noMenu')}</Text>
          ) : (
            items.map((item) => (
              <MenuItemCard
                key={item.id}
                item={item}
                allItems={items}
                venueId={venue.data!.id}
                isManager={isManager}
              />
            ))
          )}
        </View>

        {(orders.data?.items.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              You&apos;ve ordered here ({orders.data!.items.length})
            </Text>
            {orders.data!.items.map((o) => (
              <OrderAgainRow key={o.id} entry={o} venueIdOverride={venue.data!.id} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuItemCard({
  item,
  allItems,
  venueId,
  isManager,
}: {
  item: MenuItem;
  allItems: MenuItem[];
  venueId: string;
  isManager: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useDietProfile((s) => s.profile)!;
  const verdict = evaluateItem(item, profile);
  const name = displayName(item);
  const [expanded, setExpanded] = useState(false);
  const [eatOpen, setEatOpen] = useState(false);

  const alternative =
    verdict.level === 'unsafe' || verdict.level === 'caution'
      ? suggestAlternative(item, allItems, profile)
      : null;
  const altName = alternative ? displayName(alternative) : null;

  const accentColor = VERDICT_COLOR[verdict.level];

  return (
    <Pressable
      onPress={() => setExpanded((e) => !e)}
      style={[styles.card, { borderLeftColor: accentColor, borderLeftWidth: 4 }]}
    >
      {expanded && item.image_url ? (
        <Image source={{ uri: item.image_url }} style={styles.image} resizeMode="cover" />
      ) : null}

      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{name}</Text>
          <View style={styles.headerRight}>
            {verdict.effective_macros?.kcal !== undefined ? (
              <Text style={styles.kcalBadge}>{Math.round(verdict.effective_macros.kcal)} kcal</Text>
            ) : null}
            <VerdictBadge level={verdict.level} />
          </View>
        </View>

        <CookingRow method={item.cooking_method} medium={item.cooking_medium} />

        {item.allergens.length > 0 && item.allergens_declared ? (
          <Text style={styles.cardAllergens}>
            Allergens: {item.allergens.map((a) => ALLERGEN_LABELS[a as Allergen].en).join(' · ')}
          </Text>
        ) : null}

        {item.ingredients.length > 0 ? (
          <Text style={styles.cardIngredients}>
            Ingredients: {item.ingredients.join(', ')}
          </Text>
        ) : null}

        {verdict.reasons.length > 0 ? (
          <View style={styles.reasons}>
            {verdict.reasons.map((r, i) => (
              <ReasonRow key={i} reason={r} />
            ))}
          </View>
        ) : null}

        {!expanded ? (
          <Text style={styles.tapHint}>{t('venue.tapForDetails')}</Text>
        ) : null}

        {expanded ? <MacroBreakdown item={item} verdict={verdict} /> : null}

        {expanded && alternative ? (
          <View style={styles.altRow}>
            <Text style={styles.altLabel}>{t('alt.suggestion')}</Text>
            <Text style={styles.altName}>{altName}</Text>
          </View>
        ) : null}

        {expanded ? (
          <View style={styles.eatRow}>
            {isManager ? (
              <Button
                label={t('venue.editItem')}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/(app)/venues/[id]/add-item',
                    params: { id: venueId, itemId: item.id },
                  })
                }
              />
            ) : (
              <Button
                label={t('today.eatThis')}
                variant="secondary"
                onPress={() => setEatOpen(true)}
              />
            )}
          </View>
        ) : null}
      </View>

      {!isManager ? (
        <EatThisModal
          visible={eatOpen}
          item={item}
          venueId={venueId}
          effective={verdict.effective_macros}
          onClose={() => setEatOpen(false)}
        />
      ) : null}
    </Pressable>
  );
}

function CookingRow({
  method,
  medium,
}: {
  method?: CookingMethod;
  medium?: CookingMedium;
}) {
  if (!method) return null;
  const m: CookingMedium = medium ?? 'none';
  return (
    <View style={styles.cookingRow}>
      <Text style={styles.cookingLabel}>{COOKING_METHOD_LABELS[method].en}</Text>
      {m !== 'none' ? (
        <>
          <Text style={styles.cookingPlus}>·</Text>
          <Text style={styles.cookingLabel}>{COOKING_MEDIUM_LABELS[m].en}</Text>
        </>
      ) : null}
    </View>
  );
}

function fieldLabel(key: string): string {
  return MACRO_LABEL[key] ?? key;
}
function fieldUnit(key: string): string {
  return MACRO_UNIT[key] ?? '';
}

function ReasonRow({ reason }: { reason: Reason }) {
  const { t } = useTranslation();
  let text = '';
  let conditionTag: string | null = null;
  switch (reason.kind) {
    case 'allergen_match':
      text = `Contains allergen: ${ALLERGEN_LABELS[reason.allergen].en}`;
      break;
    case 'allergen_undeclared':
      text = t('venue.reasonAllergenUndeclared');
      break;
    case 'limit_breach': {
      const label = fieldLabel(reason.field);
      const unit = fieldUnit(reason.field);
      text = `Exceeds your ${label} limit (${Math.round(reason.value)}${unit} > ${Math.round(reason.limit)}${unit})`;
      if (reason.from_condition) {
        conditionTag = `(due to ${CONDITION_LABELS[reason.from_condition as Condition].en})`;
      } else if (reason.from_custom_condition) {
        conditionTag = `(due to your ${reason.from_custom_condition.name})`;
      }
      break;
    }
    case 'limit_unknown':
      text = `Unknown amount of ${fieldLabel(reason.field)}`;
      if (reason.from_condition) {
        conditionTag = `(due to ${CONDITION_LABELS[reason.from_condition as Condition].en})`;
      } else if (reason.from_custom_condition) {
        conditionTag = `(due to your ${reason.from_custom_condition.name})`;
      }
      break;
    case 'pku_ingredient':
      text = `Contains ${reason.ingredient} — high in phenylalanine (PKU)`;
      break;
    case 'banned_ingredient':
      text = `Contains ${reason.ingredient}`;
      conditionTag = `(banned by your ${reason.condition.name})`;
      break;
    case 'custom_allergen_match':
      text = `Contains your custom allergen "${reason.allergen}"`;
      conditionTag = `(matched in ${reason.matched_in})`;
      break;
    case 'cooking_method_banned':
      text = `Cooking method "${reason.method.replace('_', ' ')}" is on your avoid list`;
      if (reason.from_custom_condition) {
        conditionTag = `(from your ${reason.from_custom_condition.name})`;
      }
      break;
    case 'cooking_medium_banned':
      text = `Cooked in ${reason.medium.replace('_', ' ')} — on your avoid list`;
      if (reason.from_custom_condition) {
        conditionTag = `(from your ${reason.from_custom_condition.name})`;
      }
      break;
    case 'unverified_source':
      text = t('venue.reasonUnverified');
      break;
  }
  return (
    <Text style={styles.reason}>
      • {text}
      {conditionTag ? <Text style={styles.reasonTag}> {conditionTag}</Text> : null}
    </Text>
  );
}

function MacroBreakdown({ item, verdict }: { item: MenuItem; verdict: Verdict }) {
  const { t } = useTranslation();
  const base = item.macros ?? {};
  const cooking = verdict.cooking_contribution ?? {};
  const total = verdict.effective_macros ?? base;

  const fields: Array<{ key: keyof MenuItemMacros; label: string }> = [
    { key: 'kcal', label: t('breakdown.kcal') },
    { key: 'carbs_g', label: t('breakdown.carbs') },
    { key: 'sugar_g', label: t('breakdown.sugar') },
    { key: 'sodium_mg', label: t('breakdown.sodium') },
    { key: 'fat_g', label: t('breakdown.fat') },
    { key: 'sat_fat_g', label: t('breakdown.satFat') },
    { key: 'protein_g', label: t('breakdown.protein') },
  ];
  const present = fields.filter((f) => base[f.key] !== undefined || total[f.key] !== undefined);
  if (present.length === 0) return null;

  return (
    <View style={styles.breakdown}>
      <Text style={styles.breakdownTitle}>{t('breakdown.title')}</Text>
      <View style={styles.breakdownGridHeader}>
        <Text style={styles.breakdownColLabel} />
        <Text style={styles.breakdownColHead}>{t('breakdown.base')}</Text>
        <Text style={styles.breakdownColHead}>{t('breakdown.cooking')}</Text>
        <Text style={styles.breakdownColHead}>{t('breakdown.total')}</Text>
      </View>
      {present.map((f) => (
        <View key={f.key} style={styles.breakdownRow}>
          <Text style={styles.breakdownColLabel}>{f.label}</Text>
          <Text style={styles.breakdownCol}>{fmt(base[f.key])}</Text>
          <Text style={[styles.breakdownCol, styles.breakdownCookingCol]}>
            {fmt(cooking[f.key], '+')}
          </Text>
          <Text style={[styles.breakdownCol, styles.breakdownTotal]}>{fmt(total[f.key])}</Text>
        </View>
      ))}
    </View>
  );
}

function fmt(n: number | undefined, prefix = ''): string {
  if (n === undefined || n === null) return '—';
  return `${prefix}${Math.round(n * 10) / 10}`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorBox: { alignItems: 'center', gap: 12, maxWidth: 320 },
  errorTitle: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  errorDetail: { fontSize: 13, color: '#718096', textAlign: 'center' },
  inner: { padding: 16, gap: 16 },
  header: { gap: 4, paddingHorizontal: 4 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700', flex: 1, color: '#1a202c' },
  subtitle: { fontSize: 14, color: '#4a5568' },
  section: { gap: 12 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '600' },
  empty: { fontSize: 14, color: '#718096', fontStyle: 'italic' },
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 1,
  },
  image: { width: '100%', height: 160, backgroundColor: '#edf2f7' },
  cardBody: { padding: 14, gap: 8 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600', flex: 1, color: '#1a202c' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kcalBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1a202c',
    backgroundColor: '#edf2f7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  cookingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#ebf4ff',
    alignSelf: 'flex-start',
    borderRadius: 10,
  },
  cookingLabel: { fontSize: 12, color: '#2c5282', fontWeight: '500' },
  cookingPlus: { fontSize: 12, color: '#a0aec0' },
  cardAllergens: { fontSize: 12, color: '#4a5568' },
  cardIngredients: { fontSize: 12, color: '#4a5568', lineHeight: 16 },
  reasons: { gap: 2 },
  reason: { fontSize: 12, color: '#4a5568', lineHeight: 16 },
  reasonTag: { color: '#718096', fontStyle: 'italic' },
  tapHint: { fontSize: 11, color: '#a0aec0', fontStyle: 'italic', marginTop: 2 },
  breakdown: {
    marginTop: 8,
    paddingTop: 10,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: '#edf2f7',
    gap: 2,
  },
  breakdownTitle: { fontSize: 12, fontWeight: '600', color: '#1a202c', marginBottom: 4 },
  breakdownGridHeader: { flexDirection: 'row', paddingBottom: 4 },
  breakdownRow: { flexDirection: 'row', paddingVertical: 2 },
  breakdownColLabel: { flex: 1.4, fontSize: 12, color: '#4a5568' },
  breakdownColHead: { flex: 1, fontSize: 10, color: '#718096', textAlign: 'right', textTransform: 'uppercase' },
  breakdownCol: { flex: 1, fontSize: 12, color: '#1a202c', textAlign: 'right' },
  breakdownCookingCol: { color: '#dd6b20' },
  breakdownTotal: { fontWeight: '700' },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#edf2f7',
  },
  altLabel: { fontSize: 12, color: '#718096' },
  altName: { fontSize: 13, color: '#22543d', fontWeight: '700' },
  eatRow: { marginTop: 8 },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    gap: 12,
    elevation: 1,
  },
  orderName: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  orderMeta: { fontSize: 12, color: '#718096', marginTop: 2 },
});
