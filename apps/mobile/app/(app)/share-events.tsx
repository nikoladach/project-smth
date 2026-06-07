import {
  ALLERGEN_LABELS,
  CONDITION_LABELS,
  COOKING_MEDIUM_LABELS,
  COOKING_METHOD_LABELS,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type DietSnapshot, type ShareEventDto } from '../../src/api/client';
import { Button } from '../../src/ui/Button';

// friendly names for the numeric limit fields stored in a snapshot
const LIMIT_LABEL: Record<string, string> = {
  carbs_per_meal_g: 'Carbs / meal (g)',
  sugar_per_meal_g: 'Sugar / meal (g)',
  sodium_per_meal_mg: 'Sodium / meal (mg)',
  kcal_per_meal: 'Calories / meal',
  sat_fat_per_meal_g: 'Sat fat / meal (g)',
  carbs_per_day_g: 'Carbs / day (g)',
  sugar_per_day_g: 'Sugar / day (g)',
  sodium_per_day_mg: 'Sodium / day (mg)',
  kcal_per_day: 'Calories / day',
  sat_fat_per_day_g: 'Sat fat / day (g)',
  fat_per_day_g: 'Fat / day (g)',
  protein_per_day_g: 'Protein / day (g)',
};

function labelFrom(map: Record<string, { en: string }>, key: string): string {
  return map[key]?.en ?? key.replace(/_/g, ' ');
}

type Change = { sign: '+' | '−' | '~'; text: string };

// turn a before/after snapshot pair into a readable list of what changed
function buildDiff(before: DietSnapshot, after: DietSnapshot): Change[] {
  const out: Change[] = [];

  const setDiff = (
    b: string[] | undefined,
    a: string[] | undefined,
    label: (s: string) => string,
    noun: string,
  ) => {
    const bs = new Set(b ?? []);
    const as = new Set(a ?? []);
    for (const x of as) if (!bs.has(x)) out.push({ sign: '+', text: `${noun}: ${label(x)}` });
    for (const x of bs) if (!as.has(x)) out.push({ sign: '−', text: `${noun}: ${label(x)}` });
  };

  setDiff(before.allergens, after.allergens, (s) => labelFrom(ALLERGEN_LABELS as never, s), 'Allergen');
  setDiff(before.conditions, after.conditions, (s) => labelFrom(CONDITION_LABELS as never, s), 'Condition');
  setDiff(
    before.avoid_cooking_methods,
    after.avoid_cooking_methods,
    (s) => labelFrom(COOKING_METHOD_LABELS as never, s),
    'Avoid cooking method',
  );
  setDiff(
    before.avoid_cooking_media,
    after.avoid_cooking_media,
    (s) => labelFrom(COOKING_MEDIUM_LABELS as never, s),
    'Avoid cooked in',
  );
  setDiff(before.custom_condition_names, after.custom_condition_names, (s) => s, 'Custom condition');
  setDiff(before.custom_allergen_names, after.custom_allergen_names, (s) => s, 'Custom allergen');

  const keys = new Set([
    ...Object.keys(before.limits ?? {}),
    ...Object.keys(after.limits ?? {}),
  ]);
  for (const k of keys) {
    const bv = before.limits?.[k];
    const av = after.limits?.[k];
    if (bv === av) continue;
    const name = LIMIT_LABEL[k] ?? k.replace(/_/g, ' ');
    if (bv === undefined) out.push({ sign: '+', text: `${name}: set to ${av}` });
    else if (av === undefined) out.push({ sign: '−', text: `${name}: removed (was ${bv})` });
    else out.push({ sign: '~', text: `${name}: ${bv} → ${av}` });
  }

  if (before.limit_mode !== after.limit_mode) {
    out.push({ sign: '~', text: `Limit-breach mode: ${before.limit_mode} → ${after.limit_mode}` });
  }

  return out;
}

export default function ShareEvents() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['share-events'], queryFn: api.listShareEvents });
  const [selected, setSelected] = useState<ShareEventDto | null>(null);

  const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short' });

  const onReviewed = () => {
    void queryClient.invalidateQueries({ queryKey: ['share-events'] });
    void queryClient.invalidateQueries({ queryKey: ['diet'] });
    setSelected(null);
  };

  const approve = useMutation({
    mutationFn: (id: string) => api.approveShareEvent(id),
    onSuccess: onReviewed,
    onError: () => Alert.alert(t('events.actionFailed')),
  });
  const revert = useMutation({
    mutationFn: (id: string) => api.revertShareEvent(id),
    onSuccess: onReviewed,
    onError: () => Alert.alert(t('events.actionFailed')),
  });

  function label(kind: ShareEventDto['kind']) {
    switch (kind) {
      case 'location_read':
        return t('events.kindLocationRead');
      case 'checkin_read':
        return t('events.kindCheckinRead');
      case 'diet_read':
        return t('events.kindDietRead');
      case 'diet_edit':
        return t('events.kindDietEdit');
      case 'alert_delivered':
      default:
        return t('events.kindAlertDelivered');
    }
  }

  function reviewTag(item: ShareEventDto) {
    if (!item.reviewed_at) return null;
    const reverted = item.review_action === 'reverted';
    return (
      <Text style={[styles.tag, reverted ? styles.tagRevert : styles.tagApprove]}>
        {reverted ? t('events.revertedTag') : t('events.approvedTag')}
      </Text>
    );
  }

  function confirmRevert(id: string) {
    Alert.alert(t('events.revertConfirmTitle'), t('events.revertConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('events.revert'), style: 'destructive', onPress: () => revert.mutate(id) },
    ]);
  }

  const before = selected?.payload?.before;
  const after = selected?.payload?.after;
  const changes = before && after ? buildDiff(before, after) : [];
  const created = selected?.payload?.['created'] as string | undefined;
  const createdName = selected?.payload?.['name'] as string | undefined;
  const canRevert = !!(before && after);
  const busy = approve.isPending || revert.isPending;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('events.title') }} />
      {list.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (list.data?.items ?? []).length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>{t('events.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={list.data!.items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const isEdit = item.kind === 'diet_edit';
            const body = (
              <View style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{item.sharee_email}</Text>
                  <Text style={styles.rowSub}>{label(item.kind)}</Text>
                  {isEdit ? (
                    <Text style={styles.rowHint}>
                      {item.reviewed_at ? '' : t('events.viewChanges')}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.rowRight}>
                  {reviewTag(item)}
                  <Text style={styles.rowTime}>{formatter.format(new Date(item.ts))}</Text>
                </View>
              </View>
            );
            return isEdit ? (
              <Pressable onPress={() => setSelected(item)}>{body}</Pressable>
            ) : (
              body
            );
          }}
        />
      )}

      <Modal
        visible={selected !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('events.changesTitle')}</Text>
            {selected ? (
              <Text style={styles.modalSub}>
                {selected.sharee_email} · {formatter.format(new Date(selected.ts))}
              </Text>
            ) : null}

            <ScrollView style={styles.diffScroll}>
              {changes.length === 0 ? (
                created ? (
                  <View style={styles.changeRow}>
                    <Text style={[styles.changeSign, styles.signAdd]}>+</Text>
                    <Text style={styles.changeText}>
                      {created === 'custom_allergen' ? 'Custom allergen' : 'Custom condition'} created
                      {createdName ? `: ${createdName}` : ''}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.empty}>{t('events.noChanges')}</Text>
                )
              ) : (
                changes.map((c, i) => (
                  <View key={i} style={styles.changeRow}>
                    <Text
                      style={[
                        styles.changeSign,
                        c.sign === '+'
                          ? styles.signAdd
                          : c.sign === '−'
                            ? styles.signRemove
                            : styles.signChange,
                      ]}
                    >
                      {c.sign}
                    </Text>
                    <Text style={styles.changeText}>{c.text}</Text>
                  </View>
                ))
              )}
            </ScrollView>

            {selected && !selected.reviewed_at ? (
              <View style={styles.actions}>
                <Button
                  label={t('events.approve')}
                  onPress={() => approve.mutate(selected.id)}
                  loading={approve.isPending}
                />
                {canRevert ? (
                  <Button
                    label={t('events.revert')}
                    variant="secondary"
                    onPress={() => confirmRevert(selected.id)}
                    loading={revert.isPending}
                  />
                ) : null}
              </View>
            ) : selected?.reviewed_at ? (
              <Text style={styles.reviewedNote}>
                {selected.review_action === 'reverted'
                  ? t('events.revertedTag')
                  : t('events.approvedTag')}
              </Text>
            ) : null}

            <Button
              label={t('events.close')}
              variant="secondary"
              onPress={() => setSelected(null)}
              disabled={busy}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 14, color: '#718096' },
  list: { padding: 16, gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12, color: '#4a5568' },
  rowHint: { fontSize: 12, color: '#3182ce', marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  rowTime: { fontSize: 12, color: '#718096' },
  tag: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' },
  tagApprove: { color: '#22543d', backgroundColor: '#c6f6d5' },
  tagRevert: { color: '#822727', backgroundColor: '#fed7d7' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    gap: 12,
    maxHeight: '80%',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#1a202c' },
  modalSub: { fontSize: 12, color: '#718096' },
  diffScroll: { maxHeight: 320 },
  changeRow: { flexDirection: 'row', gap: 8, paddingVertical: 4, alignItems: 'flex-start' },
  changeSign: { fontSize: 15, fontWeight: '800', width: 16, textAlign: 'center' },
  signAdd: { color: '#2f855a' },
  signRemove: { color: '#c53030' },
  signChange: { color: '#718096' },
  changeText: { flex: 1, fontSize: 14, color: '#2d3748', lineHeight: 19 },
  actions: { gap: 8 },
  reviewedNote: { fontSize: 13, color: '#4a5568', fontStyle: 'italic', textAlign: 'center' },
});
