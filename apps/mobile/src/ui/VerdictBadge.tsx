import type { VerdictLevel } from '@app/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { VERDICT_COLOR, VERDICT_LABEL_KEY } from './verdict';

export function VerdictBadge({ level }: { level: VerdictLevel }) {
  const { t } = useTranslation();
  return (
    <View style={[styles.base, { backgroundColor: VERDICT_COLOR[level] }]}>
      <Text style={styles.label}>{t(VERDICT_LABEL_KEY[level])}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, alignSelf: 'flex-start' },
  label: { color: '#fff', fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
});
