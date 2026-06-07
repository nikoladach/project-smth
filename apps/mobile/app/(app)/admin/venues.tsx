import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type AdminVenueDto, type VenueKind } from '../../../src/api/client';
import { Button } from '../../../src/ui/Button';
import { Chip } from '../../../src/ui/Chip';
import { Field } from '../../../src/ui/Field';
import { LocationPicker } from '../../../src/ui/LocationPicker';
import { rankByQuery } from '../../../src/ui/fuzzy';

const KINDS: { value: VenueKind; label: string }[] = [
  { value: 'taverna', label: 'Taverna' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'fast_food', label: 'Fast food' },
  { value: 'cafe', label: 'Café' },
  { value: 'bar', label: 'Bar' },
  { value: 'pub', label: 'Pub' },
];

export default function AdminVenues() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const venues = useQuery({ queryKey: ['admin-venues'], queryFn: api.adminListVenues });

  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<VenueKind>('restaurant');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [address, setAddress] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [search, setSearch] = useState('');

  const create = useMutation({
    mutationFn: () => {
      if (!coords) return Promise.reject(new Error('Pick a location on the map first.'));
      return api.createVenue({
        kind,
        lat: coords.lat,
        lng: coords.lng,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}),
        ...(ownerEmail.trim() ? { owner_email: ownerEmail.trim().toLowerCase() } : {}),
      });
    },
    onSuccess: () => {
      setName('');
      setCoords(null);
      setAddress('');
      setOwnerEmail('');
      setShowNew(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-venues'] });
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  const allVenues = venues.data?.venues ?? [];
  const filtered = useMemo(
    () => rankByQuery(search, allVenues, (v) => `${v.name} ${v.address ?? ''} ${v.owner_email ?? ''}`),
    [search, allVenues],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Venues' }} />
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        {showNew ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>New venue</Text>
            <Field
              label="Name (optional — you can add it later)"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Ladadika Taverna"
            />
            <Text style={styles.sub}>Kind</Text>
            <View style={styles.chipRow}>
              {KINDS.map((k) => (
                <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
              ))}
            </View>
            <Text style={styles.sub}>Location</Text>
            <LocationPicker value={coords} onPick={(lat, lng) => setCoords({ lat, lng })} onAddress={setAddress} />
            <Field label="Address" value={address} onChangeText={setAddress} placeholder="Auto-filled from the map" />
            <Field
              label="Assign to restaurant email (optional)"
              value={ownerEmail}
              onChangeText={setOwnerEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              hint="Must be a restaurant account. Leave blank to keep it under the admin account."
            />
            <View style={styles.formButtons}>
              <Button label="Cancel" variant="secondary" onPress={() => setShowNew(false)} />
              <Button
                label="Create"
                onPress={() => create.mutate()}
                loading={create.isPending}
                disabled={!coords}
              />
            </View>
          </View>
        ) : (
          <View style={styles.topRow}>
            <Button label="+ New venue" onPress={() => setShowNew(true)} style={styles.flex1} />
            <Button
              label="Map view"
              variant="secondary"
              onPress={() => router.push('/(app)/admin/venues-map')}
              style={styles.flex1}
            />
          </View>
        )}

        {!showNew && allVenues.length > 0 ? (
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search venues by name, address, or owner…"
            placeholderTextColor="#a0aec0"
            autoCapitalize="none"
            style={styles.searchBar}
          />
        ) : null}

        {venues.isLoading ? (
          <ActivityIndicator style={{ padding: 24 }} />
        ) : allVenues.length === 0 ? (
          <Text style={styles.empty}>No venues yet.</Text>
        ) : filtered.length === 0 ? (
          <Text style={styles.empty}>No venues match “{search}”.</Text>
        ) : (
          filtered.map((v) => <AdminVenueRow key={v.id} venue={v} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function AdminVenueRow({ venue }: { venue: AdminVenueDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState('');

  const assign = useMutation({
    mutationFn: () => api.updateVenue(venue.id, { owner_email: email.trim().toLowerCase() }),
    onSuccess: () => {
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-venues'] });
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  return (
    <View style={styles.vcard}>
      <Pressable onPress={() => router.push({ pathname: '/(app)/venues/[id]', params: { id: venue.id } })}>
        <Text style={styles.name}>{venue.name}</Text>
        <Text style={styles.meta}>
          {venue.kind}
          {venue.address ? ` · ${venue.address}` : ''}
        </Text>
        <Text style={styles.owner}>
          Owner: <Text style={styles.ownerEmail}>{venue.owner_email ?? 'unassigned'}</Text>
        </Text>
      </Pressable>

      {editing ? (
        <View style={styles.assign}>
          <Field
            label=""
            value={email}
            onChangeText={setEmail}
            placeholder="owner@email.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          <View style={styles.assignBtns}>
            <Button label="Cancel" variant="secondary" onPress={() => setEditing(false)} />
            <Button
              label="Save owner"
              onPress={() => assign.mutate()}
              loading={assign.isPending}
              disabled={email.trim().length === 0}
            />
          </View>
        </View>
      ) : (
        <Button
          label="Change owner"
          variant="secondary"
          onPress={() => {
            setEmail(venue.owner_email ?? '');
            setEditing(true);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  list: { padding: 12, gap: 8 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 12, elevation: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  sub: { fontSize: 13, fontWeight: '600', color: '#1a202c' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  formButtons: { flexDirection: 'row', gap: 12, justifyContent: 'flex-end' },
  empty: { textAlign: 'center', color: '#718096', fontSize: 13, padding: 24, fontStyle: 'italic' },
  topRow: { flexDirection: 'row', gap: 8 },
  flex1: { flex: 1 },
  searchBar: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#1a202c',
    backgroundColor: '#fff',
  },
  vcard: { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 8, elevation: 1 },
  name: { fontSize: 15, fontWeight: '600', color: '#1a202c' },
  meta: { fontSize: 12, color: '#718096', marginTop: 2 },
  owner: { fontSize: 13, color: '#4a5568', marginTop: 4 },
  ownerEmail: { fontWeight: '600', color: '#2b6cb0' },
  assign: { gap: 8 },
  assignBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
});
