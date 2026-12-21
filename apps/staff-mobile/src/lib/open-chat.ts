import { router } from 'expo-router';
import { useState } from 'react';
import { useToast } from '@/ui/toast';
import { api } from './api';
import { INBOX } from './chats';

/** Opens the chat with this number, also when there is none yet. Nothing is sent: that happens in the chat. */
export function useOpenChat() {
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const open = async (phone: string) => {
    if (opening) return;
    setOpening(true);
    try {
      const { id } = await api<{ id: string }>(`${INBOX}/start`, { body: { phone } });
      router.push({ pathname: '/chats/[id]', params: { id } });
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setOpening(false);
    }
  };
  return { open, opening };
}
