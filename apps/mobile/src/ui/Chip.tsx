import { Pressable, StyleSheet, Text } from 'react-native';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function Chip({ label, selected, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        selected ? styles.selected : styles.unselected,
        pressed && styles.pressed,
      ]}
    >
      <Text style={selected ? styles.selectedLabel : styles.unselectedLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  selected: { backgroundColor: '#2b6cb0', borderColor: '#2b6cb0' },
  unselected: { backgroundColor: '#fff', borderColor: '#cbd5e0' },
  pressed: { opacity: 0.8 },
  selectedLabel: { color: '#fff', fontSize: 14, fontWeight: '500' },
  unselectedLabel: { color: '#2d3748', fontSize: 14, fontWeight: '500' },
});
