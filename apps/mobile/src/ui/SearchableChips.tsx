import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from './Button';
import type { OptionDetail } from './conditionInfo';
import { rankByQuery } from './fuzzy';

export interface PickerOption {
  value: string;
  label: string;
}

interface Props {
  options: PickerOption[];
  selected: string[];
  onToggle: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  // optional, when provided tapping an option (in the list or its chip) opens a popup describing it ("what it is / what it limits") with a confirm to add or remove, instead of toggling immediately
  // the chip's × always removes directly
  describe?: (value: string) => OptionDetail | null;
}

// a compact dropdown combobox, collapsed it shows the current picks as chips (× to remove)
// opened it reveals a search box and a scrollable, fuzzy-filtered list (closest matches surface even on a typo)
// the keyboard only appears when the search box is tapped
export function SearchableChips({
  options,
  selected,
  onToggle,
  placeholder = 'Search…',
  emptyText = 'No matches — check the spelling',
  describe,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [detailValue, setDetailValue] = useState<string | null>(null);
  const ranked = rankByQuery(query, options, (o) => o.label);
  const selectedOptions = options.filter((o) => selected.includes(o.value));

  function activate(value: string) {
    if (describe) setDetailValue(value);
    else onToggle(value);
  }

  const detail = detailValue ? describe?.(detailValue) : null;
  const detailSelected = detailValue ? selected.includes(detailValue) : false;

  return (
    <View style={styles.wrap}>
      {selectedOptions.length > 0 ? (
        <View style={styles.chips}>
          {selectedOptions.map((o) => (
            <View key={o.value} style={styles.chip}>
              <Pressable onPress={() => activate(o.value)} hitSlop={4}>
                <Text style={styles.chipText}>{o.label}</Text>
              </Pressable>
              <Pressable onPress={() => onToggle(o.value)} hitSlop={8}>
                <Text style={styles.chipX}>  ×</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <Pressable
        style={[styles.trigger, open && styles.triggerOpen]}
        onPress={() => setOpen((o) => !o)}
      >
        <Text style={styles.triggerText}>{placeholder}</Text>
        <Text style={styles.chevron}>{open ? '▲' : '▼'}</Text>
      </Pressable>

      {open ? (
        <View style={styles.panel}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Type to search…"
            placeholderTextColor="#a0aec0"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.search}
          />
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {ranked.length === 0 ? (
              <Text style={styles.empty}>{emptyText}</Text>
            ) : (
              ranked.map((o) => {
                const isSel = selected.includes(o.value);
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => activate(o.value)}
                    style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                  >
                    <Text style={[styles.rowText, isSel && styles.rowTextSel]}>{o.label}</Text>
                    {isSel ? <Text style={styles.check}>Selected</Text> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}

      <Modal
        visible={!!detail}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailValue(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setDetailValue(null)}>
          <Pressable style={styles.card} onPress={() => undefined}>
            <Text style={styles.cardTitle}>{detail?.title}</Text>
            <View style={styles.cardLines}>
              {detail?.lines.map((l, i) => (
                <Text key={i} style={styles.cardLine}>
                  • {l}
                </Text>
              ))}
            </View>
            <View style={styles.cardButtons}>
              {detailSelected ? (
                <>
                  <Button label="Close" variant="secondary" onPress={() => setDetailValue(null)} />
                  <Button
                    label="Remove"
                    variant="secondary"
                    onPress={() => {
                      if (detailValue) onToggle(detailValue);
                      setDetailValue(null);
                    }}
                  />
                </>
              ) : (
                <>
                  <Button label="Cancel" variant="secondary" onPress={() => setDetailValue(null)} />
                  <Button
                    label="Add"
                    onPress={() => {
                      if (detailValue) onToggle(detailValue);
                      setDetailValue(null);
                    }}
                  />
                </>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2b6cb0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  chipText: { fontSize: 13, color: '#fff', fontWeight: '500' },
  chipX: { fontSize: 16, color: '#cbd9ec', fontWeight: '700' },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  triggerOpen: { borderColor: '#2b6cb0', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  triggerText: { fontSize: 15, color: '#718096' },
  chevron: { fontSize: 11, color: '#718096' },
  panel: {
    marginTop: -8,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: '#2b6cb0',
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  search: {
    minHeight: 42,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#1a202c',
    borderBottomWidth: 1,
    borderBottomColor: '#edf2f7',
  },
  list: { maxHeight: 240 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  rowPressed: { backgroundColor: '#ebf4ff' },
  rowText: { fontSize: 15, color: '#2d3748' },
  rowTextSel: { color: '#2b6cb0', fontWeight: '700' },
  check: { fontSize: 15, color: '#2b6cb0', fontWeight: '700' },
  empty: { fontSize: 13, color: '#718096', fontStyle: 'italic', padding: 12 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 18,
    gap: 12,
    width: '100%',
    maxWidth: 380,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#1a202c' },
  cardLines: { gap: 6 },
  cardLine: { fontSize: 14, color: '#4a5568', lineHeight: 19 },
  cardButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 4 },
});
