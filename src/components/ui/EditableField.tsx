import { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { PencilSimple, Check } from 'phosphor-react-native';
import { colors, typography, spacing, radii } from '../../theme';

interface EditableFieldProps {
  label: string;
  value: string;
  onSave: (value: string) => void;
  multiline?: boolean;
}

export function EditableField({ label, value, onSave, multiline }: EditableFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  function save() {
    onSave(draft);
    setEditing(false);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      {editing ? (
        <View style={styles.editRow}>
          <TextInput
            style={[styles.input, multiline && { minHeight: 60 }]}
            value={draft}
            onChangeText={setDraft}
            multiline={multiline}
            autoFocus
          />
          <TouchableOpacity onPress={save} style={styles.checkButton}>
            <Check size={18} color={colors.accent} weight="bold" />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.valueRow} onPress={() => setEditing(true)}>
          <Text style={styles.value}>{value || '—'}</Text>
          <PencilSimple size={14} color={colors.text.muted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    padding: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[2],
  },
  label: {
    fontFamily: typography.sansMedium,
    fontSize: 10,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[1],
  },
  valueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  value: {
    fontFamily: typography.sansMedium,
    fontSize: 15,
    color: colors.text.primary,
    flex: 1,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
  },
  input: {
    flex: 1,
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.primary,
    padding: 0,
  },
  checkButton: {
    padding: spacing[1],
    marginTop: 2,
  },
});
