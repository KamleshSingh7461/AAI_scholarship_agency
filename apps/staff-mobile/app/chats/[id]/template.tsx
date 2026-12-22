import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/lib/api';
import { fillTemplate, firstName, INBOX, type Message, type Template } from '@/lib/chats';
import { useApi } from '@/lib/use-api';
import { Button, Card, EmptyState, ErrorState, Loader, Notice } from '@/ui/components';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const MEDIA: Record<string, string> = { IMAGE: 'picture', VIDEO: 'video', DOCUMENT: 'document' };

/** An approved template: the only message WhatsApp allows after 24 hours, or to write first. */
export default function SendTemplate() {
  const p = useLocalSearchParams<{ id: string; seen: string; name: string; optedOut: string }>();
  const toast = useToast();
  const { data, error, reload } = useApi<{ items: Template[]; error: string | null }>(`${INBOX}/templates`);
  const [t, setT] = useState<Template | null>(null);
  const [body, setBody] = useState<string[]>([]);
  const [header, setHeader] = useState('');
  const [link, setLink] = useState('');
  const [buttons, setButtons] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const clientId = useRef('');

  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const items = data.items.filter((x) => !(p.optedOut && x.category === 'MARKETING'));

  const choose = (x: Template) => {
    setT(x);
    setBody(x.bodyParams.map((_, i) => (i === 0 ? firstName({ profileName: p.name }) : '')));
    setHeader('');
    setLink('');
    setButtons({});
    clientId.current = randomUUID();
  };
  const send = async () => {
    setBusy(true);
    try {
      const m = await api<Message>(`${INBOX}/${p.id}/template`, {
        body: {
          templateName: t!.name,
          body,
          header: header || undefined,
          headerLink: link.trim() || undefined,
          buttons: t!.buttons.filter((b) => b.dynamic).map((b) => ({ index: b.index, value: buttons[b.index] ?? '' })),
          clientId: clientId.current,
          seenId: p.seen || undefined,
        },
      });
      if (m.status === 'failed') toast(`WhatsApp did not accept the template: ${m.error ?? 'unknown error'}`, 'error');
      else toast('Template sent');
      router.back();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!t) {
    return (
      <Screen>
        {data.error ? <Notice title="The list may be old">{data.error}</Notice> : null}
        {!items.length ? <EmptyState title="No template" body="There is no approved template you can send to this person." /> : null}
        {items.map((x) => (
          <Pressable key={x.name} onPress={() => choose(x)} accessibilityRole="button">
            <Card>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>{x.name.replace(/_/g, ' ')}</Text>
              <Text style={{ color: colors.slate600, marginTop: 4, lineHeight: 20 }} numberOfLines={3}>
                {fillTemplate(x.body.replace(/\s+/g, ' '), x.bodyParams, x.bodyParams.map((_, i) => (i === 0 && firstName({ profileName: p.name })) || '…'))}
              </Text>
            </Card>
          </Pressable>
        ))}
      </Screen>
    );
  }
  const dynamic = t.buttons.filter((b) => b.dynamic);
  const headerParam = !!t.header?.params.length;
  const media = t.header ? MEDIA[t.header.format] : undefined;
  const complete = body.every((v) => v.trim()) && (!headerParam || !!header.trim()) && (!media || /^https:\/\/\S+$/.test(link.trim())) && dynamic.every((b) => buttons[b.index]?.trim());
  const preview = [t.header?.text ? fillTemplate(t.header.text, t.header.params, [header]) : null, fillTemplate(t.body, t.bodyParams, body), t.footer].filter(Boolean).join('\n\n');
  return (
    <Screen>
      {headerParam ? <Field label="Title" value={header} onChangeText={setHeader} maxLength={60} /> : null}
      {media ? <Field label={`Link to the ${media}`} value={link} onChangeText={setLink} placeholder="https://…" autoCapitalize="none" autoCorrect={false} keyboardType="url" hint="A public address that starts with https://" /> : null}
      {t.bodyParams.map((k, i) => (
        <Field key={k} label={/^\d+$/.test(k) ? `Text ${k}` : k.replace(/_/g, ' ')} value={body[i]} onChangeText={(v) => setBody((b) => b.map((x, j) => (j === i ? v : x)))} />
      ))}
      {dynamic.map((b) => (
        <Field key={b.index} label={`End of the link behind “${b.text}”`} value={buttons[b.index] ?? ''} autoCapitalize="none" autoCorrect={false} onChangeText={(v) => setButtons((x) => ({ ...x, [b.index]: v }))} />
      ))}
      <Card title="They will see">
        <Text style={{ fontSize: 15.5, lineHeight: 22 }}>{preview}</Text>
      </Card>
      <View style={{ gap: space.sm }}>
        <Button title="Send" loading={busy} disabled={!complete} onPress={() => void send()} />
        <Button title="Choose another template" variant="ghost" onPress={() => setT(null)} />
      </View>
    </Screen>
  );
}
