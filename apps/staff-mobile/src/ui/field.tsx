import { StyleSheet, View, type TextInputProps } from 'react-native';
import { Text, TextInput } from './text';
import { colors, radius, space } from './theme';

/** Labelled text box. */
export function Field({ label, hint, style, ...props }: TextInputProps & { label?: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ fontSize: 14, fontWeight: '700' }}>{label}</Text> : null}
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.slate400} {...props} style={[fieldStyle.input, props.multiline && fieldStyle.multi, style]} />
      {hint ? <Text style={{ fontSize: 13, color: colors.slate500, lineHeight: 18 }}>{hint}</Text> : null}
    </View>
  );
}

export const fieldStyle = StyleSheet.create({
  input: { minHeight: 48, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.md, fontSize: 16, color: colors.ink },
  multi: { minHeight: 96, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' },
});
