import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiCached } from '../../src/api/cached';
import { Button } from '../../src/ui/Button';
import { LeafletMap, type LeafletMarker } from '../../src/ui/LeafletMap';
import { VERDICT_COLOR } from '../../src/ui/verdict';

const THESSALONIKI = { lat: 40.6401, lng: 22.9444, zoom: 13 };

export default function MapScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const [bounds, setBounds] = useState<{
    south: number;
    west: number;
    north: number;
    east: number;
  } | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [initial, setInitial] = useState(THESSALONIKI);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermissionDenied(true);
        return;
      }
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const dLat = (loc.coords.latitude - THESSALONIKI.lat) * 111;
        const dLng = (loc.coords.longitude - THESSALONIKI.lng) * 85;
        if (Math.sqrt(dLat * dLat + dLng * dLng) <= 50) {
          setInitial({ lat: loc.coords.latitude, lng: loc.coords.longitude, zoom: 14 });
        }
      } catch {
        /* keep Thessaloniki */
      }
    })();
  }, []);

  const venues = useQuery({
    queryKey: [
      'venues',
      bounds?.south.toFixed(3),
      bounds?.west.toFixed(3),
      bounds?.north.toFixed(3),
      bounds?.east.toFixed(3),
    ],
    queryFn: () => apiCached.listVenues(bounds!),
    enabled: !!bounds,
  });

  const markers: LeafletMarker[] = useMemo(
    () =>
      (venues.data?.venues ?? []).map((v) => ({
        id: v.id,
        lat: v.lat,
        lng: v.lng,
        color: VERDICT_COLOR.unknown,
        title: v.name,
        subtitle: t(`kind.${v.kind}`),
      })),
    [venues.data, t],
  );

  const onMarkerPress = useCallback(
    (id: string) => router.push({ pathname: '/(app)/venues/[id]', params: { id } }),
    [router],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('map.title') }} />
      <LeafletMap
        initialRegion={initial}
        markers={markers}
        onMarkerPress={onMarkerPress}
        onRegionChange={setBounds}
      />

      <View style={styles.overlay} pointerEvents="box-none">
        {permissionDenied ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('errors.locationDenied')}</Text>
          </View>
        ) : null}
        {venues.isFetching ? (
          <View style={styles.banner}>
            <ActivityIndicator size="small" />
            <Text style={styles.bannerText}>{t('map.loading')}</Text>
          </View>
        ) : (venues.data?.venues.length ?? 0) === 0 && !venues.isLoading && bounds ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('map.none')}</Text>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  overlay: { position: 'absolute', top: 12, left: 12, right: 12, gap: 8 },
  banner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    elevation: 2,
  },
  bannerText: { fontSize: 13, color: '#1a202c' },
});
