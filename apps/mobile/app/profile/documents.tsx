import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import type { Application, Envelope, MeResponse, Page } from '@/lib/types';
import { openDocument } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { FileRow } from '@/profile/file-row';
import { AGREEMENT_LABEL, DOC_GROUPS, DOC_LABEL } from '@/profile/options';
import { useMe } from '@/profile/use-me';
import { Badge, ErrorState, Loader, Notice } from '@/ui/components';
import { Section } from '@/ui/form';
import { colors, space } from '@/ui/theme';

/**
 * Everything the athlete has on file: profile documents (upload / replace while the profile is editable),
 * signed agreements and GST tax invoices. Links are short-lived and open in the in-app browser.
 */
export default function DocumentsScreen() {
  const me = useMe();
  const envelopes = useApi<Envelope[]>('/esign/envelopes/mine');
  const apps = useApi<Page<Application>>('/applications/mine', { pageSize: 50 });
  const mem = useApi<{ invoices: { membershipId: string; membershipNo: string; invoiceNo: string | null; invoiceDocumentId: string | null }[] }>('/marketing/membership');
  const [error, setError] = useState<string | null>(null);

  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  const p = me.data.profile;
  const locked = me.locked;
  const byType = Object.fromEntries(p.documents.map((d) => [d.type, d]));
  const listed = new Set(DOC_GROUPS.flatMap((g) => g.items.map(([t]) => t)));
  const extra = p.documents.filter((d) => !listed.has(d.type));
  const signed = (envelopes.data ?? []).filter((e) => e.signedDocumentId);
  const invoices = [
    ...(apps.data?.items ?? [])
      .filter((a) => a.award?.agencyFeeInvoiceDocumentId)
      .map((a) => ({ key: a.id, no: a.award!.agencyFeeInvoiceNo ?? '', sub: `Admin fee · ${a.award!.awardNo}`, doc: a.award!.agencyFeeInvoiceDocumentId! })),
    ...(mem.data?.invoices ?? [])
      .filter((i) => i.invoiceDocumentId)
      .map((i) => ({ key: i.membershipId, no: i.invoiceNo ?? '', sub: `Membership · ${i.membershipNo}`, doc: i.invoiceDocumentId! })),
  ];

  const attach = async (type: string, documentId: string) => {
    setError(null);
    try {
      await api<MeResponse>('/athletes/me/documents', { method: 'PUT', body: { documents: [{ type, documentId }] } });
      await me.refresh();
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  };

  return (
    <ScrollView
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={me.refreshing} onRefresh={() => (me.refresh(), envelopes.refresh(), apps.refresh())} tintColor={colors.brand600} />}
    >
      <Stack.Screen options={{ title: 'Documents' }} />
      {locked ? (
        <Notice tone="blue" title="Your profile has been submitted">
          You can view your documents here. They cannot be changed while the profile is locked; contact support if something is wrong.
        </Notice>
      ) : (
        <Text style={st.lead}>Upload a photo or a PDF of each document. The ones marked * are needed before you can submit your profile.</Text>
      )}
      {me.data.completeness.aadhaarVerified ? <Notice tone="green" title="Aadhaar verified">{me.data.completeness.requiredDocuments.includes('DOB_PROOF') ? 'Your ID and address are already proven. Your Aadhaar shows only a year of birth, so a date of birth proof is still needed.' : 'Your ID, date of birth and address are already proven.'}</Notice> : null}
      {error ? <Notice tone="red" title={error} /> : null}

      {signed.length > 0 ? (
        <Section title={`Signed agreements · ${signed.length}`}>
          {signed.map((e) => (
            <OpenRow key={e.id} title={e.title} sub={`${AGREEMENT_LABEL[e.agreementType] ?? e.agreementType} · signed ${date(e.signedAt)}`} documentId={e.signedDocumentId!} />
          ))}
        </Section>
      ) : null}

      {invoices.length > 0 ? (
        <Section title={`Tax invoices · ${invoices.length}`}>
          {invoices.map((i) => (
            <OpenRow key={i.key} title={`GST tax invoice ${i.no}`} sub={i.sub} documentId={i.doc} />
          ))}
        </Section>
      ) : null}

      {DOC_GROUPS.map((g) => (
        <Section key={g.title} title={g.title}>
          {g.items.map(([type, label, mandatory]) => {
            const d = byType[type];
            const required = me.data!.completeness.requiredDocuments.includes(type);
            // Not asked for when the Aadhaar check already covers it.
            if (!d && (locked || (mandatory && !required))) return null;
            return (
              <FileRow
                key={type}
                label={label}
                subType={type}
                required={required}
                photoOnly={type === 'PROFILE_PHOTO'}
                documentId={d?.documentId}
                status={d?.verificationStatus}
                remarks={d?.remarks}
                disabled={locked}
                onUploaded={(id) => attach(type, id)}
              />
            );
          })}
          {locked && g.items.every(([t]) => !byType[t]) ? <Text style={st.muted}>Nothing uploaded.</Text> : null}
        </Section>
      ))}

      {extra.length > 0 ? (
        <Section title="Other documents">
          {extra.map((d) => (
            <FileRow key={d.id} label={DOC_LABEL[d.type] ?? d.type} subType={d.type} documentId={d.documentId} status={d.verificationStatus} remarks={d.remarks} disabled onUploaded={() => undefined} />
          ))}
        </Section>
      ) : null}
    </ScrollView>
  );
}

function OpenRow({ title, sub, documentId }: { title: string; sub: string; documentId: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Pressable
      style={({ pressed }) => [st.openRow, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      onPress={async () => {
        setBusy(true);
        try {
          await openDocument(documentId);
        } catch (e) {
          Alert.alert('Could not open the document', (e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <View style={st.bar} />
      <View style={{ flex: 1 }}>
        <Text style={st.openTitle}>{title}</Text>
        <Text style={st.muted}>{sub}</Text>
      </View>
      {busy ? <Text style={st.muted}>…</Text> : <Badge label="Open" tone="green" />}
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  lead: { fontSize: 14, color: colors.slate600, lineHeight: 20 },
  muted: { fontSize: 13, color: colors.slate500 },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
  bar: { width: 4, alignSelf: 'stretch', backgroundColor: colors.accent600, borderRadius: 2 },
  openTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
});
