import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

interface Props extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
}

export function Field({ label, error, hint, style, ...input }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...input}
        style={[styles.input, error ? styles.inputError : null, style]}
        placeholderTextColor="#a0aec0"
      />
      {hint && !error ? <Text style={styles.hint}>{hint}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  label: { fontSize: 14, fontWeight: '500', color: '#2d3748' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#1a202c',
    backgroundColor: '#fff',
  },
  inputError: { borderColor: '#e53e3e' },
  hint: { fontSize: 12, color: '#718096' },
  error: { fontSize: 12, color: '#e53e3e' },
});
