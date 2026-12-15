import { useEffect, useState, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Switch, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eyebrow, Text, TextInput } from './text';
import { colors, fonts, radius, shadow, space } from './theme';
import { haptic } from './toast';

export function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <View style={f.section}>
      <View style={f.sectionHead}>
        <Eyebrow color={colors.brand600}>{title}</Eyebrow>
      </View>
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
  const [focused, setFocused] = useState(false);
  return (
    <Field label={label} required={required} hint={hint} error={error}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={!disabled}
        multiline={multiline}
        placeholderTextColor={colors.slate400}
        style={[f.input, multiline && f.multiline, focused && f.inputFocus, disabled && f.inputOff, !!error && f.inputError]}
        accessibilityLabel={label}
        {...rest}
        onFocus={(e) => (setFocused(true), rest.onFocus?.(e))}
        onBlur={(e) => (setFocused(false), rest.onBlur?.(e))}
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
        onPress={() => {
          if (disabled) return;
          haptic('select');
          setOpen(true);
        }}
        style={[f.input, f.select, disabled && f.inputOff]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? 'not selected'}`}
      >
        <Text style={[f.selectText, !current && { color: colors.slate400 }]} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        {!disabled ? <Ionicons name="chevron-down" size={18} color={colors.slate500} /> : null}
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
  const [query, setQuery] = useState('');
  const long = options.length > 60;
  // Without accents, so "reunion" finds Réunion.
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = plain(query.trim());
  const shown = long && q ? options.filter((o) => plain(o.label).includes(q)) : options;
  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);
  const body = (
    <>
      <Pressable style={f.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[f.sheet, { paddingBottom: insets.bottom + space.md }]}>
        <Text style={f.sheetTitle}>{title}</Text>
        {long ? (
          <TextInput style={[f.input, { marginBottom: space.sm }]} value={query} onChangeText={setQuery} placeholder="Type to search" placeholderTextColor={colors.slate400} autoCorrect={false} accessibilityLabel={`Search: ${title}`} />
        ) : null}
        <FlatList
          data={shown}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(o) => o.value}
          style={{ maxHeight: 420 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item.value)} style={({ pressed }) => [f.option, pressed && { backgroundColor: colors.slate100 }]} accessibilityRole="button">
              <Text style={[f.optionText, item.value === selected && f.optionOn]}>{item.label}</Text>
              {item.value === selected ? <Ionicons name="checkmark" size={20} color={colors.brand600} /> : null}
            </Pressable>
          )}
        />
        <Pressable onPress={onClose} style={f.cancel} accessibilityRole="button">
          <Text style={f.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {long ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </Modal>
  );
}

export function SwitchRow({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={f.switchRow}>
      <Text style={f.switchLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={(v) => (haptic('select'), onChange(v))}
        disabled={disabled}
        trackColor={{ true: colors.brand600, false: colors.slate300 }}
        thumbColor={colors.chalk}
        ios_backgroundColor={colors.slate300}
        accessibilityLabel={label}
      />
    </View>
  );
}

/** Tick box with a label that can wrap over several lines. */
export function Checkbox({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('select');
        onChange(!checked);
      }}
      style={f.check}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      hitSlop={4}
    >
      <View style={[f.box, checked && f.boxOn]}>{checked ? <Ionicons name="checkmark" size={16} color={colors.chalk} /> : null}</View>
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <Text style={f.checkText}>{children}</Text> : children}</View>
    </Pressable>
  );
}

export const f = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 32 },
  box: { width: 24, height: 24, borderRadius: radius.xs, borderWidth: 2, borderColor: 'rgba(18,17,16,0.4)', alignItems: 'center', justifyContent: 'center', marginTop: 1, backgroundColor: colors.chalk },
  boxOn: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  checkText: { fontSize: 14.5, lineHeight: 21, color: colors.ink },
  section: { backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, gap: space.lg, ...shadow },
  sectionHead: { borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: space.sm },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  hint: { fontSize: 12.5, color: colors.slate500, lineHeight: 17 },
  error: { fontSize: 12.5, color: colors.brand700, fontWeight: '600' },
  input: { minHeight: 50, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.md, fontSize: 16, color: colors.ink },
  inputFocus: { borderWidth: 2, borderColor: colors.ink, paddingHorizontal: space.md - 1 },
  multiline: { minHeight: 104, paddingTop: space.md, textAlignVertical: 'top' },
  inputOff: { backgroundColor: colors.paper2, color: colors.slate600, borderColor: 'transparent' },
  inputError: { borderWidth: 2, borderColor: colors.brand600 },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontSize: 16, color: colors.ink, flex: 1 },
  chev: { color: colors.slate500, fontSize: 14, marginLeft: space.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(18,17,16,0.5)' },
  sheet: { backgroundColor: colors.chalk, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space.md, paddingHorizontal: space.lg },
  sheetTitle: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: colors.slate500, marginBottom: space.sm, marginTop: space.sm },
  option: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 50, paddingHorizontal: space.sm, borderRadius: radius.sm },
  optionText: { fontSize: 16, color: colors.ink },
  optionOn: { color: colors.brand700, fontWeight: '700' },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 52, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line },
  cancelText: { fontSize: 16, fontWeight: '700', color: colors.slate600 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 },
  switchLabel: { flex: 1, fontSize: 15, color: colors.ink, lineHeight: 21 },
});
