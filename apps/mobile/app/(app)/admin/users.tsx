import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type AdminUserDto } from '../../../src/api/client';
import { Button } from '../../../src/ui/Button';
import { Chip } from '../../../src/ui/Chip';
import { Field } from '../../../src/ui/Field';

const ROLES = ['individual', 'restaurant', 'caregiver'] as const;

export default function AdminUsers() {
  const queryClient = useQueryClient();
  const users = useQuery({ queryKey: ['admin-users'], queryFn: api.adminListUsers });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const create = useMutation({
    mutationFn: () => api.adminCreateRestaurant({ email: email.trim().toLowerCase(), password }),
    onSuccess: (u) => {
      setEmail('');
      setPassword('');
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      Alert.alert('Restaurant account created', `${u.email} can now log in.`);
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Users' }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New restaurant account</Text>
          <Text style={styles.hint}>
            Creates a restaurant login. They can add their own venues and menus, nothing else.
          </Text>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            hint="At least 8 characters."
          />
          <Button
            label="Create restaurant account"
            onPress={() => create.mutate()}
            loading={create.isPending}
            disabled={email.trim().length === 0 || password.length < 8}
          />
        </View>

        <Text style={styles.sectionTitle}>All users</Text>
        {users.isLoading ? (
          <ActivityIndicator style={{ padding: 24 }} />
        ) : (
          (users.data?.items ?? []).map((u) => <UserRow key={u.id} user={u} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function UserRow({ user }: { user: AdminUserDto }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [role, setRole] = useState(user.role);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const isAdminRow = user.role === 'admin';
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-users'] });

  const save = useMutation({
    mutationFn: () =>
      api.adminUpdateUser(user.id, {
        role,
        ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        ...(password ? { password } : {}),
      }),
    onSuccess: () => {
      setEditing(false);
      setEmail('');
      setPassword('');
      void invalidate();
      Alert.alert('Saved', 'User updated.');
    },
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  const remove = useMutation({
    mutationFn: () => api.adminDeleteUser(user.id),
    onSuccess: () => void invalidate(),
    onError: (e: Error) => Alert.alert('Error', e.message),
  });

  function confirmDelete() {
    Alert.alert(
      `Permanently delete ${user.email}?`,
      'This removes the account and all of its data. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => remove.mutate() },
      ],
    );
  }

  return (
    <View style={styles.userCard}>
      <View style={styles.rowTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowEmail}>{user.email}</Text>
          <Text style={styles.rowMeta}>{new Date(user.created_at).toLocaleDateString()}</Text>
        </View>
        <View style={[styles.roleBadge, badgeStyle(user.role)]}>
          <Text style={styles.roleBadgeText}>{user.role}</Text>
        </View>
      </View>

      {isAdminRow ? null : editing ? (
        <View style={styles.editor}>
          <Text style={styles.sub}>Role</Text>
          <View style={styles.chipRow}>
            {ROLES.map((r) => (
              <Chip key={r} label={r} selected={role === r} onPress={() => setRole(r)} />
            ))}
          </View>
          <Field
            label="New email (optional)"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder={user.email}
          />
          <Field
            label="New password (optional)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            hint="At least 8 characters."
          />
          <View style={styles.editorBtns}>
            <Button label="Cancel" variant="secondary" onPress={() => setEditing(false)} />
            <Button
              label="Save"
              onPress={() => save.mutate()}
              loading={save.isPending}
              disabled={password.length > 0 && password.length < 8}
            />
          </View>
        </View>
      ) : (
        <View style={styles.editorBtns}>
          <Button label="Edit" variant="secondary" onPress={() => setEditing(true)} />
          <Button label="Delete" variant="secondary" onPress={confirmDelete} loading={remove.isPending} />
        </View>
      )}
    </View>
  );
}

function badgeStyle(role: string) {
  if (role === 'admin') return { backgroundColor: '#c53030' };
  if (role === 'restaurant') return { backgroundColor: '#2b6cb0' };
  return { backgroundColor: '#718096' };
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  inner: { padding: 16, gap: 12 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 12, elevation: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1a202c' },
  hint: { fontSize: 12, color: '#4a5568', lineHeight: 17 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1a202c', textTransform: 'uppercase', letterSpacing: 1, marginTop: 8 },
  userCard: { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 10, elevation: 1 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowEmail: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
  rowMeta: { fontSize: 12, color: '#718096', marginTop: 2 },
  roleBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  roleBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  editor: { gap: 10, borderTopWidth: 1, borderTopColor: '#edf2f7', paddingTop: 10 },
  sub: { fontSize: 13, fontWeight: '600', color: '#1a202c' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  editorBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
});
