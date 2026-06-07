import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, UrlTile, PROVIDER_DEFAULT } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type CaregiverDietSummary } from '../../../../src/api/client';
import { CaregiverFoodEntry } from '../../../../src/ui/CaregiverFoodEntry';
import { VerdictBadge } from '../../../../src/ui/VerdictBadge';

export default function CaregiverNow() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const now = useQuery({
    queryKey: ['caregiver-now', id],
    queryFn: () => api.getCaregiverNow(id!),
    enabled: !!id,
    refetchInterval: 15_000,
  });

  const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('sharing.nowTitle') }} />
      {now.isLoading || !now.data ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.header}>
            <Text style={styles.email}>{now.data.sharer_email}</Text>
            <Text style={styles.scopes}>{now.data.scopes.join(' · ')}</Text>
          </View>

          {now.data.diet || now.data.scopes.includes('manage_diet') ? (
            <DietSummary
              diet={now.data.diet}
              canEdit={now.data.scopes.includes('manage_diet')}
              onEdit={() =>
                router.push({ pathname: '/(app)/sharing/[id]/diet', params: { id: id! } })
              }
            />
          ) : null}

          {now.data.location ? (
            <View style={styles.mapWrap}>
              <MapView
                style={styles.map}
                provider={PROVIDER_DEFAULT}
                initialRegion={{
                  latitude: now.data.location.lat,
                  longitude: now.data.location.lng,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }}
                showsUserLocation={false}
                scrollEnabled
                zoomEnabled
              >
                <UrlTile urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} />
                <Marker
                  coordinate={{ latitude: now.data.location.lat, longitude: now.data.location.lng }}
                  title={now.data.sharer_email}
                />
              </MapView>
              <Text style={styles.metaInline}>
                {t('sharing.lastSeen', {
                  when: formatter.format(new Date(now.data.location.recorded_at)),
                })}
              </Text>
            </View>
          ) : (
            <View style={styles.noLocBox}>
              <Text style={styles.noLoc}>{t('sharing.noLocation')}</Text>
            </View>
          )}

          {now.data.scopes.includes('check_ins') ? (
            <Pressable
              style={({ pressed }) => [styles.sectionBox, pressed && styles.pressed]}
              onPress={() =>
                router.push({
                  pathname: '/(app)/sharing/[id]/history',
                  params: { id: id!, tab: 'visits' },
                })
              }
            >
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Latest visit</Text>
                <Text style={styles.tapHint}>Today's visits →</Text>
              </View>
              {now.data.latest_check_in ? (
                <View style={styles.checkinRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.checkinVenue}>{now.data.latest_check_in.venue_name}</Text>
                    <Text style={styles.checkinTime}>
                      {formatter.format(new Date(now.data.latest_check_in.occurred_at))}
                    </Text>
                  </View>
                  <VerdictBadge level={now.data.latest_check_in.verdict} />
                </View>
              ) : (
                <Text style={styles.empty}>{t('sharing.noCheckin')}</Text>
              )}
            </Pressable>
          ) : (
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Latest visit</Text>
              <Text style={styles.empty}>{t('sharing.noCheckin')}</Text>
            </View>
          )}

          {now.data.today ? (
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>{t('caregiverToday.section')}</Text>
              <Text style={styles.todayHeadline}>
                {Math.round(now.data.today.totals.kcal)} {t('caregiverToday.kcal')} ·{' '}
                {t('caregiverToday.entries', { count: now.data.today.entry_count })}
              </Text>
              {now.data.today.latest_entries.length === 0 ? (
                <Text style={styles.empty}>{t('caregiverToday.none')}</Text>
              ) : (
                now.data.today.latest_entries.map((e) => (
                  <CaregiverFoodEntry key={e.id} dietSummary={now.data!.diet} entry={e} />
                ))
              )}
            </View>
          ) : null}

          {now.data.scopes.includes('check_ins') ? (
            <Pressable
              style={styles.historyBtn}
              onPress={() =>
                router.push({ pathname: '/(app)/sharing/[id]/history', params: { id: id! } })
              }
            >
              <Text style={styles.historyBtnText}>View full history →</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function DietSummary({
  diet,
  canEdit,
  onEdit,
}: {
  diet: CaregiverDietSummary | null;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const hasAnything =
    !!diet &&
    diet.allergens.length +
      diet.conditions.length +
      diet.custom_conditions.length +
      diet.custom_allergens.length +
      diet.avoid_cooking_methods.length +
      diet.avoid_cooking_media.length >
      0;
  const body = (
    <>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>What they need to avoid</Text>
        {canEdit ? <Text style={styles.tapHint}>View &amp; edit →</Text> : null}
      </View>
      {!hasAnything ? (
        <Text style={styles.empty}>No dietary restrictions configured.</Text>
      ) : null}
      {diet ? <DietLines diet={diet} /> : null}
    </>
  );
  if (canEdit) {
    return (
      <Pressable style={({ pressed }) => [styles.dietBox, pressed && styles.pressed]} onPress={onEdit}>
        {body}
      </Pressable>
    );
  }
  return <View style={styles.dietBox}>{body}</View>;
}

function DietLines({ diet }: { diet: CaregiverDietSummary }) {
  return (
    <>
      {diet.allergens.length > 0 ? (
        <Text style={styles.dietLine}>Allergens: {diet.allergens.join(' · ')}</Text>
      ) : null}
      {diet.custom_allergens.length > 0 ? (
        <Text style={styles.dietLine}>
          Custom allergens: {diet.custom_allergens.map((a) => a.name).join(' · ')}
        </Text>
      ) : null}
      {diet.conditions.length > 0 ? (
        <Text style={styles.dietLine}>Conditions: {diet.conditions.join(' · ')}</Text>
      ) : null}
      {diet.custom_conditions.length > 0 ? (
        <Text style={styles.dietLine}>
          Custom conditions: {diet.custom_conditions.map((c) => c.name).join(' · ')}
        </Text>
      ) : null}
      {diet.avoid_cooking_methods.length > 0 ? (
        <Text style={styles.dietLine}>
          Avoiding cooking methods: {diet.avoid_cooking_methods.join(' · ')}
        </Text>
      ) : null}
      {diet.avoid_cooking_media.length > 0 ? (
        <Text style={styles.dietLine}>
          Avoiding cooked in: {diet.avoid_cooking_media.join(' · ')}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 12, gap: 12 },
  header: { padding: 8, gap: 4 },
  email: { fontSize: 16, fontWeight: '700' },
  scopes: { fontSize: 11, color: '#718096', textTransform: 'uppercase' },
  dietBox: { backgroundColor: '#fff', padding: 14, borderRadius: 10, gap: 6, elevation: 1 },
  dietLine: { fontSize: 13, color: '#1a202c' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1a202c' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tapHint: { fontSize: 12, color: '#2b6cb0', fontWeight: '600' },
  pressed: { opacity: 0.6 },
  mapWrap: { position: 'relative', borderRadius: 10, overflow: 'hidden', backgroundColor: '#fff', elevation: 1 },
  map: { height: 220 },
  metaInline: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    textAlign: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingVertical: 6,
    borderRadius: 6,
    fontSize: 12,
    color: '#4a5568',
  },
  noLocBox: { padding: 16, alignItems: 'center', backgroundColor: '#fff', borderRadius: 10 },
  noLoc: { fontSize: 14, color: '#718096' },
  sectionBox: { backgroundColor: '#fff', padding: 14, borderRadius: 10, gap: 8, elevation: 1 },
  empty: { fontSize: 14, color: '#718096', fontStyle: 'italic' },
  checkinRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkinVenue: { fontSize: 15, fontWeight: '600' },
  checkinTime: { fontSize: 12, color: '#718096', marginTop: 2 },
  todayHeadline: { fontSize: 14, fontWeight: '600', color: '#22543d' },
  historyBtn: {
    padding: 14,
    backgroundColor: '#2b6cb0',
    borderRadius: 10,
    alignItems: 'center',
  },
  historyBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
