import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { COUNTRIES, countryByIso, countryLabel, HOME_COUNTRY } from '@aci/contracts';
import { type Option, Sheet } from '@/ui/form';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const inIndiaFirst = [countryByIso(HOME_COUNTRY), ...COUNTRIES.filter((c) => c.iso !== HOME_COUNTRY)];
const DIAL_OPTIONS: Option[] = inIndiaFirst.map((c) => ({ value: c.iso, label: countryLabel(c) }));
/** Country names, for addresses. */
export const COUNTRY_OPTIONS: Option[] = inIndiaFirst.map((c) => ({ value: c.name, label: c.name }));

/** The "+91" in front of a mobile number: tap it to choose another country. */
export function CountryCode({ iso, onChange, style }: { iso: string; onChange: (iso: string) => void; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  const c = countryByIso(iso);
  return (
    <>
      <Pressable
        onPress={() => (haptic('select'), setOpen(true))}
        hitSlop={8}
        style={[{ flexDirection: 'row', alignItems: 'center', gap: 4 }, style]}
        accessibilityRole="button"
        accessibilityLabel={`Country code: ${c.name}, +${c.dial}. Tap to change.`}
      >
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink }}>+{c.dial}</Text>
        <Ionicons name="chevron-down" size={14} color={colors.slate500} />
      </Pressable>
      <Sheet
        visible={open}
        title="Your country"
        options={DIAL_OPTIONS}
        selected={iso}
        onClose={() => setOpen(false)}
        onPick={(v) => {
          onChange(v);
          setOpen(false);
        }}
      />
    </>
  );
}

export const phonePlaceholder = (iso: string) => (iso === HOME_COUNTRY ? '98765 43210' : 'Mobile number');

/** What to say when `toE164` refuses the number (same words as the website). */
export const phoneProblem = (iso: string) =>
  iso === HOME_COUNTRY ? 'Enter a 10-digit Indian mobile number, or choose your country.' : `Check the number: this is not a ${countryByIso(iso).name} mobile number.`;
