import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

interface Props {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
}

export function TagInput({ label, values, onChange, placeholder, max = 30 }: Props) {
  const [draft, setDraft] = useState('');

  function commit() {
    const v = draft.trim();
    if (!v || values.includes(v) || values.length >= max) {
      setDraft('');
      return;
    }
    onChange([...values, v]);
    setDraft('');
  }

  function remove(v: string) {
    onChange(values.filter((x) => x !== v));
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={commit}
          onBlur={commit}
          returnKeyType="done"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={placeholder}
          placeholderTextColor="#a0aec0"
          style={styles.input}
        />
      </View>
      {values.length > 0 ? (
        <View style={styles.chips}>
          {values.map((v) => (
            <Pressable key={v} onPress={() => remove(v)} style={styles.chip}>
              <Text style={styles.chipText}>{v}</Text>
              <Text style={styles.chipX}>  ×</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 14, fontWeight: '500', color: '#2d3748' },
  row: { flexDirection: 'row' },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#1a202c',
    backgroundColor: '#fff',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#edf2f7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  chipText: { fontSize: 13, color: '#2d3748' },
  chipX: { fontSize: 16, color: '#718096', fontWeight: '600' },
});
