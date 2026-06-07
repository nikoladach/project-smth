import { StyleSheet, Text, View } from 'react-native';

interface Props {
  label: string;
  value: number;
  target?: number;
  unit?: string;
}

export function ProgressBar({ label, value, target, unit }: Props) {
  const hasTarget = target !== undefined && target > 0;
  const pct = hasTarget ? Math.min(100, Math.round((value / target!) * 100)) : 0;
  const over = hasTarget && value > target!;
  const fillColor = over ? '#ef4444' : pct >= 80 ? '#f59e0b' : '#22c55e';
  const valueText = `${Math.round(value)}${unit ? ' ' + unit : ''}`;
  const targetText = hasTarget
    ? ` / ${Math.round(target!)}${unit ? ' ' + unit : ''}`
    : '';

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>
          {valueText}
          {hasTarget ? <Text style={styles.target}>{targetText}</Text> : null}
        </Text>
      </View>
      <View style={styles.track}>
        {hasTarget ? (
          <View style={[styles.fill, { width: `${pct}%`, backgroundColor: fillColor }]} />
        ) : (
          <View style={[styles.fill, { width: '100%', backgroundColor: '#e2e8f0' }]} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, color: '#1a202c', fontWeight: '500' },
  value: { fontSize: 13, color: '#1a202c' },
  target: { color: '#a0aec0' },
  track: { height: 6, backgroundColor: '#edf2f7', borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
