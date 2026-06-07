import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type UpdateVenueBody, type VenueDto, type VenueKind } from '../../../../src/api/client';
import { apiCached } from '../../../../src/api/cached';
import { useAuth } from '../../../../src/stores/auth';
import { Button } from '../../../../src/ui/Button';
import { Chip } from '../../../../src/ui/Chip';
import { Field } from '../../../../src/ui/Field';
import { LocationPicker } from '../../../../src/ui/LocationPicker';

const KINDS: { value: VenueKind; label: string }[] = [
  { value: 'taverna', label: 'Taverna' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'fast_food', label: 'Fast food' },
  { value: 'cafe', label: 'Café' },
  { value: 'bar', label: 'Bar' },
  { value: 'pub', label: 'Pub' },
];

export default function EditVenue() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isAdmin = useAuth((s) => s.user?.role === 'admin');

  const venue = useQuery({
    queryKey: ['venue', id],
    queryFn: () => apiCached.getVenue(id!),
    enabled: !!id,
  });

  const [name, setName] = useState('');
  const [kind, setKind] = useState<VenueKind>('restaurant');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    const v = venue.data as VenueDto | null | undefined;
    if (!v || seeded) return;
    setSeeded(true);
    // "Untitled venue" is a placeholder so start blank so the admin types the real name
    setName(v.name && v.name !== 'Untitled venue' ? v.name : '');
    setKind(v.kind);
    setAddress(v.address ?? '');
    setCoords({ lat: v.lat, lng: v.lng });
  }, [venue.data, seeded]);

  const save = useMutation({
    mutationFn: () => {
      const body: UpdateVenueBody = { kind };
      if (name.trim()) body.name = name.trim();
      body.address = address.trim();
      if (coords) {
        body.lat = coords.lat;
        body.lng = coords.lng;
      }
      if (isAdmin && ownerEmail.trim()) body.owner_email = ownerEmail.trim().toLowerCase();
      return api.updateVenue(id!, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['venue', id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-venues'] });
      void queryClient.invalidateQueries({ queryKey: ['my-venues'] });
      router.back();
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  if (venue.isLoading && !venue.data) {
    return (
      <SafeAreaView style={styles.center}>
        <Stack.Screen options={{ title: 'Edit venue' }} />
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Edit venue' }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Ladadika Taverna" />
        <Text style={styles.sub}>Kind</Text>
        <View style={styles.chipRow}>
          {KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </View>
        <Text style={styles.sub}>Location</Text>
        <LocationPicker value={coords} onPick={(lat, lng) => setCoords({ lat, lng })} onAddress={setAddress} />
        <Field label="Address" value={address} onChangeText={setAddress} />
        {isAdmin ? (
          <Field
            label="Reassign owner (restaurant email)"
            value={ownerEmail}
            onChangeText={setOwnerEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="restaurant@email.com"
            hint="Must be a restaurant account. Leave blank to keep the current owner."
          />
        ) : null}
        <Button label="Save" onPress={() => save.mutate()} loading={save.isPending} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  inner: { padding: 20, gap: 16 },
  sub: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
