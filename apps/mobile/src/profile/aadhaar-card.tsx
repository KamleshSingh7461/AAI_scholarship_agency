import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { DIGILOCKER_HERE, openDigiLocker } from '@/lib/digilocker';
import { date, statusLabel } from '@/lib/format';
import type { MeResponse } from '@/lib/types';
import { Button, Notice } from '@/ui/components';
import { Checkbox, Section, SelectField, TextField } from '@/ui/form';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const FIELD: Record<string, string> = { name: 'name', dateOfBirth: 'date of birth', gender: 'gender' };
const WHO = [
  { value: 'SELF', label: 'Mine, and I am 18 or older' },
  { value: 'GUARDIAN', label: 'The athlete is under 18, I am the parent or guardian' },
];

/**
 * Aadhaar verification through DigiLocker (same rules and consent wording as the web portal's aadhaar-panel.tsx; the
 * wording is versioned on the server, so change all of them together).
 */
export function AadhaarCard({ me, onChanged }: { me: MeResponse; onChanged: () => Promise<unknown> | void }) {
  const toast = useToast();
  const { profile: p, verification: v } = me;
  const id = p.identity;
  const knownMinor = me.completeness.isMinor;
  const [by, setBy] = useState(knownMinor ? 'GUARDIAN' : '');
  const [guardian, setGuardian] = useState(p.guardianName ?? '');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (id?.status === 'VERIFIED')
    return (
      <Notice tone="green" title="Aadhaar verified">
        Checked with DigiLocker on {date(id.verifiedAt)}. {id.verifiedDateOfBirth ? 'No ID, date of birth or address proof to upload.' : `Your Aadhaar shows only the year ${id.verifiedYearOfBirth}, so please add your full date of birth and a proof of it.`}
      </Notice>
    );
  if (id?.status === 'REJECTED')
    return (
      <Notice tone="amber" title="Aadhaar verification was not accepted">
        {`${id.remarks ?? ''} Please upload your documents, or contact support.`.trim()}
      </Notice>
    );

  const start = async () => {
    setError(null);
    setBusy(true);
    try {
      if (!DIGILOCKER_HERE) {
        await openDigiLocker('');
        await onChanged();
        return;
      }
      const { url } = await api<{ url: string }>('/athletes/me/identity/digilocker/start', {
        method: 'POST',
        body: { consent: agreed, consentBy: by, ...(by === 'GUARDIAN' ? { guardianName: guardian.trim() } : {}) },
      });
      await openDigiLocker(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const accept = async () => {
    setError(null);
    setBusy(true);
    try {
      await api<MeResponse>('/athletes/me/identity/accept', { method: 'POST', body: {} });
      await onChanged();
      toast('Your profile now matches your Aadhaar');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const differs: [string, string, string][] = [];
  if (id?.status === 'REVIEW') {
    if (id.mismatch.includes('name')) differs.push(['Name', [p.firstName, p.lastName].filter(Boolean).join(' '), id.verifiedName]);
    if (id.mismatch.includes('dateOfBirth')) differs.push(['Date of birth', date(p.dateOfBirth), id.verifiedDateOfBirth ? date(id.verifiedDateOfBirth) : `year ${id.verifiedYearOfBirth}`]);
    if (id.mismatch.includes('gender')) differs.push(['Gender', statusLabel(p.gender), statusLabel(id.verifiedGender)]);
  }
  const ready = agreed && !!by && (by === 'SELF' || guardian.trim().length > 1);

  return (
    <View style={{ gap: space.lg }}>
      {id?.status === 'REVIEW' ? (
        <View style={{ gap: space.md }}>
          <Notice tone="amber" title={`Your Aadhaar shows a different ${id.mismatch.map((m) => FIELD[m] ?? m).join(' and ')}`}>
            {differs.map(([k, a, b]) => `${k}: ${a} on your profile, ${b} on Aadhaar.`).join(' ')}{' '}
            {v.canAcceptAadhaar ? 'If your profile has a typing mistake, use the Aadhaar details.' : 'Our team will check this. Nothing you filled in has been changed.'}
          </Notice>
          {v.canAcceptAadhaar ? <Button title="Use my Aadhaar details" onPress={accept} loading={busy} /> : null}
        </View>
      ) : null}
      {v.canStart ? (
        <Section title={id ? 'Used the wrong Aadhaar? Verify again' : 'Verify with Aadhaar'}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.slate600 }}>
            Fastest way: about a minute, and no ID, date of birth or address documents to upload. You sign in on DigiLocker and we fill in your details. Keep the mobile number linked to the athlete&apos;s Aadhaar with you for the OTP.
          </Text>
          {DIGILOCKER_HERE ? (
            <>
              <SelectField label="Whose Aadhaar is it?" required value={by} options={knownMinor ? WHO.slice(1) : WHO} onChange={setBy} />
              {by === 'GUARDIAN' ? <TextField label="Parent or guardian's name" required value={guardian} onChangeText={setGuardian} autoCapitalize="words" maxLength={120} /> : null}
              <Checkbox checked={agreed} onChange={setAgreed}>
                I agree that Alumni Connect India may get the athlete&apos;s name, date of birth, gender and address from Aadhaar through DigiLocker, once, to verify this account and fill in this profile. The Aadhaar number, photo and document are not stored. This is optional.
              </Checkbox>
              <Button title="Continue to DigiLocker" onPress={start} loading={busy} disabled={!ready} />
            </>
          ) : (
            <Button title="Verify on our website" onPress={start} loading={busy} />
          )}
        </Section>
      ) : null}
      {error ? <Notice tone="red" title={error} /> : null}
    </View>
  );
}
