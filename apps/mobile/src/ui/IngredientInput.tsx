import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '../api/client';

interface Props {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
}

// like TagInput, but autocompletes from the shared, server-side ingredient dictionary (fuzzy so it surfaces close matches on a typo) and contributes new entries back to it when the parent form saves
// values are stored normalized (lowercased) to match the engine's ingredient matching
export function IngredientInput({ label, values, onChange, placeholder, max = 50 }: Props) {
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const q = draft.trim();
    if (timer.current) clearTimeout(timer.current);
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    timer.current = setTimeout(() => {
      api
        .searchIngredients(q)
        .then((r) => setSuggestions(r.items))
        .catch(() => setSuggestions([]));
    }, 200);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [draft]);

  function add(raw: string) {
    const v = raw.trim().toLowerCase();
    if (!v || values.includes(v) || values.length >= max) {
      setDraft('');
      setSuggestions([]);
      return;
    }
    onChange([...values, v]);
    setDraft('');
    setSuggestions([]);
  }

  function remove(v: string) {
    onChange(values.filter((x) => x !== v));
  }

  const draftTrim = draft.trim().toLowerCase();
  const visibleSuggestions = suggestions.filter((s) => !values.includes(s));
  const showAdd =
    draftTrim.length > 0 && !visibleSuggestions.includes(draftTrim) && !values.includes(draftTrim);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={() => add(draft)}
        returnKeyType="done"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor="#a0aec0"
        style={styles.input}
      />

      {draftTrim.length > 0 && (visibleSuggestions.length > 0 || showAdd) ? (
        <View style={styles.suggestions}>
          {visibleSuggestions.map((s) => (
            <Pressable key={s} onPress={() => add(s)} style={styles.sugg}>
              <Text style={styles.suggText}>{s}</Text>
            </Pressable>
          ))}
          {showAdd ? (
            <Pressable onPress={() => add(draft)} style={styles.sugg}>
              <Text style={styles.addText}>+ Add “{draftTrim}”</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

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
  suggestions: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  sugg: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  suggText: { fontSize: 14, color: '#2d3748' },
  addText: { fontSize: 14, color: '#2b6cb0', fontWeight: '600' },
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
