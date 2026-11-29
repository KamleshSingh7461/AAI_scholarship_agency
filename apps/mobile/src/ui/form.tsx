import { useState, type ReactNode } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from './theme';

export function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <View style={f.section}>
      <Text style={f.sectionTitle}>{title}</Text>
      {note ? <Text style={f.hint}>{note}</Text> : null}
      {children}
    </View>
  );
}

export function Field({ label, required, hint, error, children }: { label: string; required?: boolean; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <View style={f.field}>
      <Text style={f.label}>
        {label}
        {required ? <Text style={{ color: colors.brand600 }}> *</Text> : null}
      </Text>
      {children}
      {error ? <Text style={f.error}>{error}</Text> : hint ? <Text style={f.hint}>{hint}</Text> : null}
    </View>
  );
}

export function TextField({
  label,
  required,
  hint,
  error,
  value,
  onChangeText,
  disabled,
  multiline,
  ...rest
}: { label: string; required?: boolean; hint?: string; error?: string | null; value: string; onChangeText: (v: string) => void; disabled?: boolean } & Omit<TextInputProps, 'value' | 'onChangeText' | 'editable'>) {
  return (
    <Field label={label} required={required} hint={hint} error={error}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={!disabled}
        multiline={multiline}
        placeholderTextColor={colors.slate400}
        style={[f.input, multiline && f.multiline, disabled && f.inputOff, !!error && f.inputError]}
        accessibilityLabel={label}
        {...rest}
      />
    </Field>
  );
}

export interface Option {
  value: string;
  label: string;
}

/** Tap to open a full list in a bottom sheet. Works the same on Android and iOS. */
export function SelectField({
  label,
  required,
  hint,
  value,
  options,
  onChange,
  disabled,
  placeholder = 'Select',
}: {
  label: string;
  required?: boolean;
  hint?: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Field label={label} required={required} hint={hint}>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        style={[f.input, f.select, disabled && f.inputOff]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? 'not selected'}`}
      >
        <Text style={[f.selectText, !current && { color: colors.slate400 }]} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        {!disabled ? <Text style={f.chev}>▾</Text> : null}
      </Pressable>
      <Sheet
        visible={open}
        title={label}
        onClose={() => setOpen(false)}
        options={options}
        selected={value}
        onPick={(v) => {
          onChange(v);
          setOpen(false);
        }}
      />
    </Field>
  );
}

export function Sheet({
  visible,
  title,
  options,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: Option[];
  selected?: string;
  onPick: (v: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={f.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[f.sheet, { paddingBottom: insets.bottom + space.md }]}>
        <Text style={f.sheetTitle}>{title}</Text>
        <FlatList
          data={options}
          keyExtractor={(o) => o.value}
          style={{ maxHeight: 420 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item.value)} style={({ pressed }) => [f.option, pressed && { backgroundColor: colors.slate100 }]} accessibilityRole="button">
              <Text style={[f.optionText, item.value === selected && f.optionOn]}>{item.label}</Text>
              {item.value === selected ? <Text style={f.optionOn}>✓</Text> : null}
            </Pressable>
          )}
        />
        <Pressable onPress={onClose} style={f.cancel} accessibilityRole="button">
          <Text style={f.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

export function SwitchRow({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={f.switchRow}>
      <Text style={f.switchLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.brand500, false: colors.slate300 }} accessibilityLabel={label} />
    </View>
  );
}

/** Tick box with a label that can wrap over several lines. */
export function Checkbox({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <Pressable
      onPress={() => !disabled && onChange(!checked)}
      style={f.check}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      hitSlop={4}
    >
      <View style={[f.box, checked && f.boxOn]}>{checked ? <Text style={f.tickMark}>✓</Text> : null}</View>
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <Text style={f.checkText}>{children}</Text> : children}</View>
    </Pressable>
  );
}

export const f = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.slate400, alignItems: 'center', justifyContent: 'center', marginTop: 1, backgroundColor: colors.white },
  boxOn: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  tickMark: { color: colors.white, fontSize: 14, fontWeight: '800' },
  checkText: { fontSize: 14, lineHeight: 20, color: colors.ink },
  section: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.slate200, gap: space.md },
  sectionTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.brand600 },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: '600', color: colors.slate700 },
  hint: { fontSize: 12, color: colors.slate500, lineHeight: 17 },
  error: { fontSize: 12, color: '#b91c1c' },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate300, backgroundColor: colors.white, paddingHorizontal: space.md, fontSize: 16, color: colors.ink },
  multiline: { minHeight: 96, paddingTop: space.md, textAlignVertical: 'top' },
  inputOff: { backgroundColor: colors.slate50, color: colors.slate600 },
  inputError: { borderColor: '#dc2626' },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontSize: 16, color: colors.ink, flex: 1 },
  chev: { color: colors.slate500, fontSize: 14, marginLeft: space.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,19,36,0.45)' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: space.lg, paddingHorizontal: space.lg },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: space.sm },
  option: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: space.sm, borderRadius: radius.sm },
  optionText: { fontSize: 16, color: colors.ink },
  optionOn: { color: colors.brand700, fontWeight: '700' },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.slate100 },
  cancelText: { fontSize: 16, fontWeight: '700', color: colors.slate600 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  switchLabel: { flex: 1, fontSize: 15, color: colors.ink },
});
