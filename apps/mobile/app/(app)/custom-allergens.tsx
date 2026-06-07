import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type CustomAllergenDto } from '../../src/api/client';
import { Button } from '../../src/ui/Button';
import { Field } from '../../src/ui/Field';

export default function CustomAllergensScreen() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['custom-allergens'], queryFn: api.listCustomAllergens });

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');

  const create = useMutation({
    mutationFn: () =>
      api.createCustomAllergen({
        name: name.trim(),
        ...(notes.trim().length > 0 ? { notes: notes.trim() } : {}),
      }),
    onSuccess: () => {
      setName('');
      setNotes('');
      void queryClient.invalidateQueries({ queryKey: ['custom-allergens'] });
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteCustomAllergen(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['custom-allergens'] }),
  });

  function confirmDelete(item: CustomAllergenDto) {
    Alert.alert(`Delete "${item.name}"?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(item.id) },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Custom allergens' }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New custom allergen</Text>
          <Text style={styles.hint}>
            Add an allergen not covered by the 14 standard ones. It stays private to you
            until an admin approves it for everyone. The engine matches it case-insensitively
            against menu item allergens and ingredients.
          </Text>
          <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. kiwi" />
          <Field
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Why you need this, common ingredient names…"
          />
          <Button
            label="Submit for review"
            onPress={() => create.mutate()}
            loading={create.isPending}
            disabled={name.trim().length === 0}
          />
        </View>

        <Text style={styles.sectionTitle}>Your custom allergens</Text>
        {(list.data?.items ?? []).length === 0 ? (
          <Text style={styles.empty}>None yet</Text>
        ) : (
          (list.data?.items ?? []).map((a) => (
            <View key={a.id} style={styles.item}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{a.name}</Text>
                <Text style={styles.itemMeta}>
                  {a.status === 'approved'
                    ? 'Approved · available to everyone'
                    : a.status === 'rejected'
                      ? 'Rejected by reviewer'
                      : 'Pending review · usable by you'}
                </Text>
                {a.notes ? <Text style={styles.itemNotes}>{a.notes}</Text> : null}
              </View>
              <Button label="Delete" variant="secondary" onPress={() => confirmDelete(a)} />
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  inner: { padding: 16, gap: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    gap: 12,
    elevation: 1,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  hint: { fontSize: 12, color: '#4a5568', lineHeight: 17 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1a202c', textTransform: 'uppercase', letterSpacing: 1, marginTop: 8 },
  empty: { fontSize: 14, color: '#718096', fontStyle: 'italic' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    elevation: 1,
  },
  itemName: { fontSize: 15, fontWeight: '600', color: '#1a202c' },
  itemMeta: { fontSize: 12, color: '#718096', marginTop: 2 },
  itemNotes: { fontSize: 12, color: '#4a5568', marginTop: 4 },
});
