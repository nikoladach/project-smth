import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../../src/api/client';
import { LeafletMap, type LeafletMarker } from '../../../src/ui/LeafletMap';
import { rankByQuery } from '../../../src/ui/fuzzy';

const THESSALONIKI = { lat: 40.6401, lng: 22.9444, zoom: 12 };

export default function AdminVenuesMap() {
  const router = useRouter();
  const venues = useQuery({ queryKey: ['admin-venues'], queryFn: api.adminListVenues });
  const [search, setSearch] = useState('');

  const allMarkers: LeafletMarker[] = useMemo(
    () =>
      (venues.data?.venues ?? []).map((v) => ({
        id: v.id,
        lat: v.lat,
        lng: v.lng,
        color: '#2b6cb0',
        title: v.name,
        subtitle: `${v.kind}${v.owner_email ? ` · ${v.owner_email}` : ' · unassigned'}`,
      })),
    [venues.data],
  );

  const markers = useMemo(
    () => rankByQuery(search, allMarkers, (m) => `${m.title} ${m.subtitle ?? ''}`),
    [search, allMarkers],
  );

  // recenter on the best match while searching
  const focus = search.trim() && markers[0] ? { lat: markers[0].lat, lng: markers[0].lng, zoom: 16 } : null;

  const initial = allMarkers[0]
    ? { lat: allMarkers[0].lat, lng: allMarkers[0].lng, zoom: 12 }
    : THESSALONIKI;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'All venues' }} />
      <LeafletMap
        initialRegion={initial}
        markers={markers}
        focus={focus}
        onMarkerPress={(id) => router.push({ pathname: '/(app)/venues/[id]', params: { id } })}
        onRegionChange={() => Keyboard.dismiss()}
      />
      <View style={styles.overlay} pointerEvents="box-none">
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search venues…"
          placeholderTextColor="#a0aec0"
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => Keyboard.dismiss()}
          style={styles.searchBar}
        />
        {search.trim() ? (
          <Text style={styles.hint}>
            {markers.length} match{markers.length === 1 ? '' : 'es'} · tap a pin to open
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  // right-aligned + narrow so the Leaflet zoom controls (top-left) stay tappable
  overlay: { position: 'absolute', top: 12, left: 12, right: 12, gap: 8, alignItems: 'flex-end' },
  searchBar: {
    width: '62%',
    height: 38,
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
    color: '#1a202c',
    backgroundColor: 'rgba(255,255,255,0.97)',
    elevation: 2,
  },
  hint: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    fontSize: 13,
    color: '#1a202c',
    elevation: 2,
    overflow: 'hidden',
  },
});
