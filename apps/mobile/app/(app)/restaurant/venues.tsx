import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../../src/api/client';
import { Button } from '../../../src/ui/Button';

export default function RestaurantVenues() {
  const router = useRouter();
  const venues = useQuery({ queryKey: ['my-venues'], queryFn: api.listMyVenues });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'My venues' }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <Text style={styles.hint}>
          Your venues are set up by an administrator. You can add and edit the food served at each
          one.
        </Text>

        {venues.isLoading ? (
          <ActivityIndicator style={{ padding: 24 }} />
        ) : (venues.data?.venues ?? []).length === 0 ? (
          <Text style={styles.empty}>
            No venues assigned to you yet. Ask your administrator to add one.
          </Text>
        ) : (
          (venues.data?.venues ?? []).map((v) => (
            <View key={v.id} style={styles.row}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/(app)/venues/[id]', params: { id: v.id } })}
              >
                <Text style={styles.name}>{v.name}</Text>
                <Text style={styles.meta}>
                  {v.kind}
                  {v.address ? ` · ${v.address}` : ''}
                </Text>
              </Pressable>
              <Button
                label="Add food"
                variant="secondary"
                onPress={() =>
                  router.push({ pathname: '/(app)/venues/[id]/add-item', params: { id: v.id } })
                }
              />
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  inner: { padding: 16, gap: 12 },
  hint: { fontSize: 13, color: '#718096' },
  empty: { textAlign: 'center', color: '#718096', fontSize: 13, padding: 24, fontStyle: 'italic' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 10, padding: 12, elevation: 1 },
  name: { fontSize: 15, fontWeight: '600', color: '#1a202c' },
  meta: { fontSize: 12, color: '#718096', marginTop: 2 },
});
