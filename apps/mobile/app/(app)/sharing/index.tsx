import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError, type ShareDto, type ShareScope } from '../../../src/api/client';
import { Button } from '../../../src/ui/Button';
import { Field } from '../../../src/ui/Field';

export default function Sharing() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();

  const outgoing = useQuery({ queryKey: ['shares', 'outgoing'], queryFn: api.listShares });
  const incoming = useQuery({ queryKey: ['shares', 'incoming'], queryFn: api.listIncomingShares });

  const [email, setEmail] = useState('');
  const [scopes, setScopes] = useState<ShareScope[]>(['check_ins', 'alerts']);

  const invite = useMutation({
    mutationFn: () =>
      api.createShare({ sharee_email: email.trim().toLowerCase(), scopes }),
    onSuccess: () => {
      setEmail('');
      void queryClient.invalidateQueries({ queryKey: ['shares', 'outgoing'] });
      Alert.alert(t('sharing.invited'));
    },
    onError: (err: Error) => {
      const msg =
        err instanceof ApiError && err.code === 'cannot_share_with_self'
          ? t('sharing.cannotShareSelf')
          : t('errors.unexpected');
      Alert.alert(msg);
    },
  });

  const revoke = useMutation({
    mutationFn: (id: string) => api.revokeShare(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shares', 'outgoing'] }),
  });

  const accept = useMutation({
    mutationFn: (id: string) => api.acceptShare(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shares', 'incoming'] }),
  });

  function toggleScope(s: ShareScope) {
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  function confirmRevoke(id: string) {
    Alert.alert(t('sharing.revokeConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('sharing.revoke'), style: 'destructive', onPress: () => revoke.mutate(id) },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('sharing.title') }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <Section title={t('sharing.inviteTitle')}>
          <Field
            label={t('sharing.inviteEmail')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          <ScopeRow label={t('sharing.scopeLocation')} value={scopes.includes('location')} onChange={() => toggleScope('location')} />
          <ScopeRow label={t('sharing.scopeCheckIns')} value={scopes.includes('check_ins')} onChange={() => toggleScope('check_ins')} />
          <ScopeRow label={t('sharing.scopeAlerts')} value={scopes.includes('alerts')} onChange={() => toggleScope('alerts')} />
          <ScopeRow label={t('sharing.scopeManageDiet')} value={scopes.includes('manage_diet')} onChange={() => toggleScope('manage_diet')} />
          <Button
            label={t('sharing.invite')}
            onPress={() => invite.mutate()}
            loading={invite.isPending}
            disabled={email.length === 0 || scopes.length === 0}
          />
        </Section>

        <Section title={t('sharing.outgoing')}>
          {(outgoing.data?.items ?? []).length === 0 ? (
            <Text style={styles.empty}>{t('sharing.empty')}</Text>
          ) : (
            outgoing.data!.items.map((s) => (
              <ShareRow
                key={s.id}
                share={s}
                rightLabel={t('sharing.revoke')}
                onRight={() => confirmRevoke(s.id)}
              />
            ))
          )}
        </Section>

        <Section title={t('sharing.incoming')}>
          {(incoming.data?.items ?? []).length === 0 ? (
            <Text style={styles.empty}>{t('sharing.noIncoming')}</Text>
          ) : (
            incoming.data!.items.map((s) =>
              s.status === 'pending' ? (
                <ShareRow
                  key={s.id}
                  share={s}
                  asIncoming
                  rightLabel={t('sharing.accept')}
                  onRight={() => accept.mutate(s.id)}
                />
              ) : (
                <ShareRow
                  key={s.id}
                  share={s}
                  asIncoming
                  rightLabel="→"
                  onRight={() =>
                    router.push({ pathname: '/(app)/sharing/[id]', params: { id: s.id } })
                  }
                />
              ),
            )
          )}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function ScopeRow({ label, value, onChange }: { label: string; value: boolean; onChange: () => void }) {
  return (
    <View style={styles.scopeRow}>
      <Text style={styles.scopeLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

function ShareRow({
  share,
  rightLabel,
  onRight,
  asIncoming,
}: {
  share: ShareDto;
  rightLabel: string;
  onRight: () => void;
  asIncoming?: boolean;
}) {
  const { t } = useTranslation();
  const who = asIncoming ? share.sharer_email : share.sharee_email;
  const statusLabel = share.status === 'pending' ? t('sharing.pending') : t('sharing.active');
  return (
    <View style={styles.shareRow}>
      <View style={styles.shareText}>
        <Text style={styles.shareWho}>{who}</Text>
        <Text style={styles.shareMeta}>
          {statusLabel} · {share.scopes.join(' · ')}
        </Text>
      </View>
      <Button label={rightLabel} variant="secondary" onPress={onRight} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 20, gap: 24 },
  section: { gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '600' },
  empty: { fontSize: 14, color: '#718096', fontStyle: 'italic' },
  scopeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scopeLabel: { fontSize: 14, color: '#1a202c' },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
  },
  shareText: { flex: 1, gap: 2 },
  shareWho: { fontSize: 15, fontWeight: '600' },
  shareMeta: { fontSize: 12, color: '#718096' },
});
