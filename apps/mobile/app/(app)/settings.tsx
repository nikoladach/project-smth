import * as FileSystem from 'expo-file-system';
import { Stack, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api/client';
import { useAuth } from '../../src/stores/auth';
import { useSettings } from '../../src/stores/settings';
import { Button } from '../../src/ui/Button';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const loaded = useSettings((s) => s.loaded);
  const settings = useSettings((s) => s.settings);
  const load = useSettings((s) => s.load);
  const setAlertMode = useSettings((s) => s.setAlertMode);
  const setPublishLocation = useSettings((s) => s.setPublishLocation);
  const logout = useAuth((s) => s.logout);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  async function exportData() {
    setExporting(true);
    try {
      const res = await api.exportData();
      const file = `${FileSystem.cacheDirectory}${res.filename}`;
      await FileSystem.writeAsStringAsync(file, res.data, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(file, { mimeType: res.mime, dialogTitle: 'Dietary Companion export' });
      } else {
        Alert.alert(t('settings.exportData'), file);
      }
    } catch {
      Alert.alert(t('settings.exportFailed'));
    } finally {
      setExporting(false);
    }
  }

  function confirmDelete() {
    Alert.alert(t('settings.deleteConfirmTitle'), t('settings.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteAction'),
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await api.deleteAccount();
          } catch {
            /* fall through to local logout regardless */
          } finally {
            await logout();
            setDeleting(false);
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: t('settings.title') }} />
      <ScrollView contentContainerStyle={styles.inner}>
        <Section title={t('settings.alertMode')}>
          <Row
            label={t('settings.modeReactive')}
            value={settings.alert_mode === 'reactive'}
            onChange={() => void setAlertMode('reactive')}
          />
          <Row
            label={t('settings.modeProactive')}
            value={settings.alert_mode === 'proactive'}
            onChange={() => void setAlertMode('proactive')}
          />
        </Section>

        <Section title={t('settings.publishLocation')}>
          <Row
            label={t('settings.publishLocation')}
            hint={t('settings.publishLocationHint')}
            value={settings.publish_location}
            onChange={(v) => void setPublishLocation(v)}
          />
        </Section>

        <Section title={t('events.viewLog')}>
          <Button
            label={t('events.viewLog')}
            variant="secondary"
            onPress={() => router.push('/(app)/share-events')}
          />
        </Section>

        <Section title={t('settings.account')}>
          <Button
            label={exporting ? t('settings.exporting') : t('settings.exportData')}
            variant="secondary"
            onPress={exportData}
            loading={exporting}
          />
          <Button
            label={t('settings.deleteAccount')}
            variant="secondary"
            onPress={confirmDelete}
            loading={deleting}
          />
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

function Row({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 20, gap: 24 },
  section: { gap: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#1a202c' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
  },
  rowText: { flex: 1, gap: 4 },
  rowLabel: { fontSize: 14, color: '#1a202c' },
  rowHint: { fontSize: 12, color: '#718096' },
});
