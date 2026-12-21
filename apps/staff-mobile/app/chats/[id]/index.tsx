import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { chatName, clock, closingSoon, dayLabel, fillQuick, INBOX, mediaKind, newestMessage, type ChatDetail, type Message, type QuickReply, type TimelineItem } from '@/lib/chats';
import { chooseAttachment, type Attachment } from '@/lib/files';
import { remindAbout } from '@/lib/remind-about';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Button, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { fieldStyle } from '@/ui/field';
import { Text, TextInput } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';
import { VoicePlayer } from '@/ui/voice-player';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const base = `${INBOX}/${id}`;
  const chat = useApi<ChatDetail>(base);
  const tl = useApi<{ items: TimelineItem[] }>(`${base}/timeline`);
  const quick = useApi<QuickReply[]>(`${INBOX}/quick-replies`);
  const reload = () => Promise.all([chat.reload(), tl.reload()]);
  usePoll(reload, 4000);

  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showQuick, setShowQuick] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [file, setFile] = useState<Attachment | null>(null);
  const [busy, setBusy] = useState(false);
  // The same message sent again after a lost connection keeps its id, so the person gets it once
  const sendId = useRef({ body: '', id: '' });

  const items = useMemo(() => [...(tl.data?.items ?? [])].reverse(), [tl.data]);
  const byWaId = useMemo(() => new Map(items.flatMap((i) => (i.type === 'message' && i.providerMessageId ? [[i.providerMessageId, i] as const] : []))), [items]);
  const newest = newestMessage(tl.data?.items)?.id;
  const c = chat.data;
  const unread = c?.unreadCount ?? 0;
  useEffect(() => {
    if (unread && newest) void api(`${base}/seen`, { body: { messageId: newest } }).catch(() => undefined);
  }, [base, unread, newest]);

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      await reload();
      setBusy(false);
    }
  };
  const takeOver = () => run(() => api(`${base}/assign`, { body: { assigneeId: user!.id } }));
  const send = () =>
    run(async () => {
      const body = text.trim();
      if (!body && !(file && mode === 'reply')) return;
      if (mode === 'note') await api(`${base}/notes`, { body: { body } });
      else {
        const what = file ? `${file.name}:${file.base64.length}:${body}` : body;
        if (sendId.current.body !== what) sendId.current = { body: what, id: randomUUID() };
        const guard = { replyTo: replyTo?.id, clientId: sendId.current.id, seenId: newest };
        const m = file
          ? await api<Message>(`${base}/file`, { body: { contentBase64: file.base64, fileName: file.name, caption: body || undefined, ...guard }, timeoutMs: 90_000 })
          : await api<Message>(`${base}/reply`, { body: { body, ...guard } });
        sendId.current = { body: '', id: '' };
        setFile(null);
        if (m.status === 'failed') toast(`WhatsApp did not accept the message: ${m.error ?? 'unknown error'}`, 'error');
      }
      setText('');
      setReplyTo(null);
    });

  const attach = async (from: 'camera' | 'library' | 'pdf') => {
    setShowFiles(false);
    try {
      const f = await chooseAttachment(from);
      if (f) setFile(f);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  if (!c || !tl.data) {
    const error = chat.error ?? tl.error;
    return error ? <ErrorState message={error.message} onRetry={() => void reload()} /> : <Loader />;
  }
  const colleague = c.assigneeId && c.assigneeId !== user?.id ? (c.assigneeName ?? 'A colleague') : null;
  const closing = closingSoon(c.windowClosesAt, Date.now());
  const template = () => router.push({ pathname: '/chats/[id]/template', params: { id, seen: newest ?? '', name: c.profileName ?? '', optedOut: c.optedOut ? '1' : '' } });
  // “/doc” in the text box finds a quick reply, as in the web portal
  const slash = mode === 'reply' && /^\/\S*$/.test(text) ? text.slice(1).toLowerCase() : null;
  const suggestions = (quick.data ?? []).filter((r) => !slash || r.shortcut.startsWith(slash) || r.title.toLowerCase().includes(slash));
  const off = busy || (!text.trim() && !(file && mode === 'reply'));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen
        options={{
          title: chatName(c),
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 6 }}>
              <Pressable onPress={() => remindAbout('CHAT', id, chatName(c))} hitSlop={{ top: 12, bottom: 12, left: 10, right: 6 }} accessibilityRole="button" accessibilityLabel="Remind me about this chat">
                <Ionicons name="alarm-outline" size={25} color={colors.ink} />
              </Pressable>
              <Pressable onPress={() => router.push({ pathname: '/chats/[id]/details', params: { id } })} hitSlop={{ top: 12, bottom: 12, left: 6, right: 10 }} accessibilityRole="button" accessibilityLabel="Chat details">
                <Ionicons name="information-circle-outline" size={25} color={colors.ink} />
              </Pressable>
            </View>
          ),
        }}
      />
      <FlatList
        inverted
        style={{ flex: 1 }}
        data={items}
        keyExtractor={(i) => `${i.type}-${i.id}`}
        contentContainerStyle={{ padding: space.lg, gap: 6 }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => {
          const older = items[index + 1];
          const newDay = !older || dayLabel(older.at) !== dayLabel(item.at);
          return (
            <View>
              {newDay ? <Text style={st.day}>{dayLabel(item.at)}</Text> : null}
              <Item item={item} quoted={item.type === 'message' && item.replyToProviderId ? byWaId.get(item.replyToProviderId) : undefined} chatId={id} onReply={setReplyTo} />
            </View>
          );
        }}
      />

      <View style={[st.composer, { paddingBottom: insets.bottom + space.sm }]}>
        <Chips
          value={mode}
          onChange={setMode}
          options={[
            { value: 'reply', label: 'Answer' },
            { value: 'note', label: 'Note for the team' },
          ]}
        />
        {mode === 'reply' && colleague ? (
          <View style={{ gap: space.sm }}>
            <Text style={st.info}>{colleague} is answering this chat.</Text>
            <Button title="Take over" loading={busy} onPress={() => void takeOver()} />
          </View>
        ) : mode === 'reply' && !c.windowOpen ? (
          <View style={{ gap: space.sm }}>
            <Text style={st.info}>
              {c.lastInboundAt ? 'Their last message is more than 24 hours old. WhatsApp only allows an approved template now.' : 'They have not written to us yet. WhatsApp only allows an approved template.'}
            </Text>
            <Button title="Send a template" onPress={template} />
          </View>
        ) : (
          <>
            {mode === 'reply' && closing ? <Text style={[st.info, { color: colors.brand700, fontWeight: '700' }]}>{closing} left for a normal reply.</Text> : null}
            {mode === 'reply' && replyTo ? (
              <View style={st.quoting}>
                <Text style={{ flex: 1, fontSize: 13.5, color: colors.slate600 }} numberOfLines={2}>
                  {replyTo.body}
                </Text>
                <Pressable onPress={() => setReplyTo(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Do not quote this message">
                  <Ionicons name="close" size={20} color={colors.slate600} />
                </Pressable>
              </View>
            ) : null}
            {file && mode === 'reply' ? (
              <View style={st.quoting}>
                <Ionicons name={/\.pdf$/i.test(file.name) ? 'document-text-outline' : 'image-outline'} size={22} color={colors.ink} />
                <Text style={{ flex: 1, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
                  {file.name}
                </Text>
                <Pressable onPress={() => setFile(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Do not send this file">
                  <Ionicons name="close" size={20} color={colors.slate600} />
                </Pressable>
              </View>
            ) : null}
            {showFiles && mode === 'reply' ? (
              <View style={{ gap: space.sm }}>
                <Button title="Take a photo" icon="camera-outline" variant="secondary" onPress={() => void attach('camera')} />
                <Button title="Choose a photo" icon="image-outline" variant="secondary" onPress={() => void attach('library')} />
                <Button title="Choose a PDF" icon="document-text-outline" variant="secondary" onPress={() => void attach('pdf')} />
              </View>
            ) : null}
            {(showQuick || (slash !== null && suggestions.length > 0)) && mode === 'reply' ? (
              <ScrollView style={{ maxHeight: 190, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
                {quick.data?.length ? null : <Text style={st.info}>No quick replies yet. An admin can add them in the web portal.</Text>}
                <Pressable style={st.quick} accessibilityRole="button" onPress={template}>
                  <Text style={{ fontWeight: '700', fontSize: 14.5, color: colors.data }}>Send an approved template</Text>
                </Pressable>
                {suggestions.map((r) => (
                  <Pressable
                    key={r.id}
                    style={st.quick}
                    accessibilityRole="button"
                    onPress={() => {
                      setText(fillQuick(r.body, c));
                      setShowQuick(false);
                    }}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 14.5 }}>
                      {r.title} <Text style={{ fontSize: 13, color: colors.slate500 }}>/{r.shortcut}</Text>
                    </Text>
                    <Text style={{ fontSize: 13.5, color: colors.slate500 }} numberOfLines={1}>
                      {fillQuick(r.body, c)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
              {mode === 'reply' ? (
                <Pressable
                  onPress={() => {
                    setShowQuick(false);
                    setShowFiles((v) => !v);
                  }}
                  style={st.icon}
                  accessibilityRole="button"
                  accessibilityLabel="Send a photo or PDF"
                  accessibilityState={{ expanded: showFiles }}
                >
                  <Ionicons name="attach" size={24} color={colors.ink} />
                </Pressable>
              ) : null}
              {mode === 'reply' ? (
                <Pressable
                  onPress={() => {
                    setShowFiles(false);
                    setShowQuick((v) => !v);
                  }}
                  style={st.icon} accessibilityRole="button" accessibilityLabel="Quick replies" accessibilityState={{ expanded: showQuick }}>
                  <Ionicons name="flash-outline" size={22} color={colors.ink} />
                </Pressable>
              ) : null}
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                maxLength={mode === 'note' ? 2000 : file ? 1024 : 4096}
                placeholder={mode === 'note' ? 'Only the team sees this' : file ? 'Add a text' : 'Write an answer'}
                placeholderTextColor={colors.slate400}
                accessibilityLabel={mode === 'note' ? 'Note for the team' : 'Answer'}
                style={[fieldStyle.input, { flex: 1, maxHeight: 130, paddingTop: 13, paddingBottom: 13 }, mode === 'note' && { backgroundColor: '#fdf6e3' }]}
              />
              <Pressable onPress={() => void send()} disabled={off} style={[st.icon, { backgroundColor: colors.brand600 }, off && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel={mode === 'note' ? 'Save note' : 'Send'}>
                <Ionicons name={mode === 'note' ? 'checkmark' : 'send'} size={20} color={colors.white} />
              </Pressable>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const TICKS: Record<string, string> = { queued: 'sending', sent: 'sent', delivered: 'delivered', read: 'read', failed: 'not sent' };

function Item({ item: i, quoted, chatId, onReply }: { item: TimelineItem; quoted?: Message; chatId: string; onReply: (m: Message) => void }) {
  if (i.type === 'event' && i.kind === 'note') {
    return (
      <View style={st.note}>
        <Text style={{ fontSize: 14.5, lineHeight: 20 }}>{i.body}</Text>
        <Text style={st.meta}>
          Note · {i.actorName ?? 'Staff'} · {clock(i.at)}
        </Text>
      </View>
    );
  }
  if (i.type === 'event') {
    return (
      <Text style={st.event}>
        {i.body}
        {i.actorName ? ` · ${i.actorName}` : ''}
      </Text>
    );
  }
  if (i.type === 'system') {
    return (
      <View style={[st.bubble, st.out, { opacity: 0.8 }]}>
        <Text style={{ fontSize: 14.5, lineHeight: 20 }}>{i.body}</Text>
        <Text style={st.meta}>
          {i.campaignId ? 'Broadcast' : i.automationId ? 'Automation' : 'Automatic message'} · {clock(i.at)}
          {i.status === 'FAILED' ? ` · ${TICKS.failed}` : i.deliveryStatus ? ` · ${TICKS[i.deliveryStatus] ?? i.deliveryStatus}` : ''}
        </Text>
        {i.deliveryError ? <Text style={{ fontSize: 13, color: colors.brand700 }}>{i.deliveryError}</Text> : null}
      </View>
    );
  }
  const out = i.direction === 'OUT';
  const media = mediaKind(i);
  const name = i.fileName ?? 'Document';
  return (
    <Pressable onLongPress={() => !out && onReply(i)} accessibilityHint={out ? undefined : 'Hold to quote this message'} style={[st.bubble, out ? st.out : st.in]}>
      {quoted ? (
        <Text style={st.quote} numberOfLines={2}>
          {quoted.body}
        </Text>
      ) : null}
      {i.templateName ? <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.slate600 }}>Template: {i.templateName.replace(/_/g, ' ')}</Text> : null}
      {media === 'picture' ? <Button title="Open the picture" icon="image-outline" variant="secondary" onPress={() => router.push({ pathname: '/picture', params: { chat: chatId, message: i.id } })} /> : null}
      {media === 'pages' ? <Button title={name} icon="document-text-outline" variant="secondary" onPress={() => router.push({ pathname: '/file', params: { chat: chatId, message: i.id, title: name } })} /> : null}
      {media === 'voice' ? <VoicePlayer id={i.id} path={`${INBOX}/${chatId}/media/${i.id}`} /> : null}
      {media === 'other' ? <Text style={{ fontSize: 13.5, color: colors.slate600 }}>{name}: this kind of file opens in the web portal.</Text> : null}
      {i.body && !(media === 'picture' && i.body === 'Photo') && !(media === 'pages' && i.body === i.fileName) ? <Text style={{ fontSize: 15.5, lineHeight: 21 }}>{i.body}</Text> : null}
      <Text style={[st.meta, i.status === 'failed' && { color: colors.brand700, fontWeight: '700' }]}>
        {out ? `${i.auto ? 'Auto-reply' : (i.sentByName ?? 'Staff')} · ` : ''}
        {clock(i.at)}
        {out && i.status ? ` · ${TICKS[i.status] ?? i.status}` : ''}
      </Text>
      {i.status === 'failed' && i.error ? <Text style={{ fontSize: 13, color: colors.brand700 }}>{i.error}</Text> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  day: { alignSelf: 'center', fontSize: 12.5, fontWeight: '700', color: colors.slate500, paddingVertical: space.sm },
  bubble: { maxWidth: '84%', borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 9, gap: 4 },
  in: { alignSelf: 'flex-start', backgroundColor: colors.chalk, borderWidth: 1, borderColor: colors.line },
  out: { alignSelf: 'flex-end', backgroundColor: '#dfeeda' },
  note: { alignSelf: 'stretch', backgroundColor: '#fdf0cd', borderRadius: radius.lg, padding: 12, gap: 4 },
  event: { alignSelf: 'center', textAlign: 'center', fontSize: 12.5, color: colors.slate500, paddingVertical: 3 },
  meta: { fontSize: 11.5, color: colors.slate500 },
  quote: { fontSize: 13, color: colors.slate600, borderLeftWidth: 3, borderLeftColor: colors.accent600, paddingLeft: 8 },
  composer: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.paper, paddingHorizontal: space.md, paddingTop: space.sm, gap: space.sm },
  info: { fontSize: 14, lineHeight: 20, color: colors.slate600 },
  quoting: { flexDirection: 'row', gap: space.sm, alignItems: 'center', borderLeftWidth: 4, borderLeftColor: colors.accent600, backgroundColor: colors.chalk, padding: space.sm },
  quick: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 2 },
  icon: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
});
