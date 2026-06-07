import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type CheckInDto } from '../../src/api/client';
import { apiCached } from '../../src/api/cached';
import { pendingCheckInCount } from '../../src/cache/checkins';
import { OrderAgainRow } from '../../src/ui/OrderAgainRow';
import { VerdictBadge } from '../../src/ui/VerdictBadge';

const NEARBY_MS = 3 * 60 * 60 * 1000; // ±3 hours window around the visit

export default function History() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['check-ins'], queryFn: apiCached.listCheckIns });
  const [pending, setPending] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    void pendingCheckInCount().then(setPending);
  }, [list.dataUpdatedAt]);

  const formatter = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const del = useMutation({
    mutationFn: (id: string) => api.deleteCheckIn(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['check-ins'] });
      setExpandedId(null);
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  function confirmDelete(id: string) {
    Alert.alert('Delete this visit?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => del.mutate(id) },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('history.title') }} />
      {pending > 0 ? (
        <View style={styles.pendingBanner}>
          <Text style={styles.pendingText}>{t('history.pending', { count: pending })}</Text>
        </View>
      ) : null}
      {list.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (list.data?.items ?? []).length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>{t('history.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={list.data!.items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <CheckInRow
              checkIn={item}
              expanded={expandedId === item.id}
              onToggle={() => setExpandedId((cur) => (cur === item.id ? null : item.id))}
              onDelete={() => confirmDelete(item.id)}
              onVisit={() =>
                router.push({ pathname: '/(app)/venues/[id]', params: { id: item.venue_id } })
              }
              format={(d) => formatter.format(d)}
              deleting={del.isPending}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

function CheckInRow({
  checkIn,
  expanded,
  onToggle,
  onDelete,
  onVisit,
  format,
  deleting,
}: {
  checkIn: CheckInDto;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onVisit: () => void;
  format: (d: Date) => string;
  deleting: boolean;
}) {
  const occurredAt = new Date(checkIn.occurred_at);
  const from = new Date(occurredAt.getTime() - NEARBY_MS).toISOString();
  const to = new Date(occurredAt.getTime() + NEARBY_MS).toISOString();

  const orders = useQuery({
    queryKey: ['check-in-orders', checkIn.id],
    queryFn: () => api.listFoodEntries({ from, to, venue_id: checkIn.venue_id }),
    enabled: expanded,
  });

  return (
    <View style={styles.rowWrap}>
      <Pressable onPress={onToggle} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{checkIn.venue_name}</Text>
          <Text style={styles.rowSubtitle}>
            {format(occurredAt)} · {expanded ? 'tap to collapse' : 'tap to see what you ate'}
          </Text>
        </View>
        <View style={styles.rowRight}>
          <VerdictBadge level={checkIn.verdict} />
          <Pressable
            hitSlop={6}
            onPress={(e) => {
              e.stopPropagation();
              onVisit();
            }}
            style={({ pressed }) => [styles.visitBtn, pressed && styles.visitBtnPressed]}
          >
            <Text style={styles.visitBtnText}>Visit again →</Text>
          </Pressable>
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.expanded}>
          <Text style={styles.ordersTitle}>
            {orders.data?.items.length ?? 0} items eaten around this visit ·
            tap any item to see macros or re-order it
          </Text>
          {orders.isLoading ? <ActivityIndicator size="small" /> : null}
          {(orders.data?.items ?? []).map((o) => (
            <OrderAgainRow key={o.id} entry={o} venueIdOverride={checkIn.venue_id} />
          ))}
          {!orders.isLoading && (orders.data?.items.length ?? 0) === 0 ? (
            <Text style={styles.empty}>No food log entries within ±3 hours of this visit.</Text>
          ) : null}

          <View style={styles.expandedActions}>
            <Pressable onPress={onDelete} hitSlop={6} disabled={deleting} style={styles.deleteBtn}>
              <Text style={styles.deleteText}>{deleting ? '…' : 'Delete this visit'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  pendingBanner: { backgroundColor: '#fef3c7', padding: 12 },
  pendingText: { color: '#92400e', fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 13, color: '#718096', fontStyle: 'italic' },
  list: { padding: 16, gap: 8 },
  rowWrap: { backgroundColor: '#fff', borderRadius: 10, overflow: 'hidden', elevation: 1 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pressed: { backgroundColor: '#f7fafc' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#1a202c' },
  rowSubtitle: { fontSize: 12, color: '#718096' },
  rowRight: { alignItems: 'flex-end', gap: 6 },
  visitBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  visitBtnPressed: { backgroundColor: '#edf2f7' },
  visitBtnText: { fontSize: 12, color: '#2b6cb0', fontWeight: '600' },
  expanded: {
    paddingHorizontal: 14,
    paddingBottom: 12,
    paddingTop: 4,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#edf2f7',
  },
  ordersTitle: { fontSize: 12, fontWeight: '600', color: '#1a202c', marginTop: 6 },
  order: {
    paddingVertical: 6,
  },
  orderHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orderName: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  orderMeta: { fontSize: 12, color: '#718096', marginTop: 2 },
  orderExpanded: { gap: 8, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#edf2f7' },
  orderImage: { width: '100%', height: 120, borderRadius: 6, backgroundColor: '#edf2f7' },
  orderMetaLine: { fontSize: 12, color: '#4a5568' },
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
  expandedActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#edf2f7',
  },
  viewVenueBtn: { paddingVertical: 4 },
  viewVenue: { fontSize: 14, color: '#2b6cb0', fontWeight: '600' },
  deleteBtn: { paddingVertical: 4 },
  deleteText: { fontSize: 14, color: '#c53030', fontWeight: '600' },
});
