import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CONSENT_VERSIONS, type ConsentKind } from '../../src/policy';
import { Button } from '../../src/ui/Button';

interface Row {
  kind: ConsentKind;
  required: boolean;
  labelKey: string;
}

const ROWS: Row[] = [
  { kind: 'gdpr', required: true, labelKey: 'consent.gdpr' },
  { kind: 'health_data', required: true, labelKey: 'consent.health' },
  { kind: 'location_bg', required: false, labelKey: 'consent.locationBg' },
  { kind: 'share', required: false, labelKey: 'consent.share' },
];

export default function Consent() {
  const { t } = useTranslation();
  const router = useRouter();
  const [granted, setGranted] = useState<Record<ConsentKind, boolean>>({
    gdpr: false,
    health_data: false,
    location_bg: false,
    share: false,
  });

  const requiredOk = ROWS.every((r) => !r.required || granted[r.kind]);

  function accept() {
    const consents = ROWS.filter((r) => granted[r.kind]).map((r) => ({
      kind: r.kind,
      version: CONSENT_VERSIONS[r.kind],
    }));
    router.push({ pathname: '/(auth)/register', params: { consents: JSON.stringify(consents) } });
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.inner}>
        <Text style={styles.title}>{t('consent.title')}</Text>
        <Text style={styles.body}>{t('consent.body')}</Text>
        <View style={styles.rows}>
          {ROWS.map((r) => (
            <View key={r.kind} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.rowLabel}>{t(r.labelKey)}</Text>
                <Text style={styles.rowTag}>
                  {r.required ? t('consent.required') : t('consent.optional')}
                </Text>
              </View>
              <Switch
                value={granted[r.kind]}
                onValueChange={(v) => setGranted((g) => ({ ...g, [r.kind]: v }))}
              />
            </View>
          ))}
        </View>
        <Button label={t('consent.accept')} onPress={accept} disabled={!requiredOk} />
        <Button label={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 24, gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  body: { fontSize: 14, color: '#4a5568' },
  rows: { gap: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 14, color: '#1a202c' },
  rowTag: { fontSize: 12, color: '#718096', textTransform: 'uppercase' },
});
