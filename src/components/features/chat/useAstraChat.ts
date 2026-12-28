'use client';

import { useRef, useState } from 'react';
import type { ChatMessage } from '@/types';
import { trimHistory } from '@/lib/ai/chatHistory';

export interface AstraChatMessage extends ChatMessage {
  id: string;
  isError?: boolean;
}

let messageSeq = 0;
function createMessageId(): string {
  messageSeq += 1;
  return `astra-msg-${messageSeq}`;
}

const WELCOME_MESSAGE: AstraChatMessage = {
  id: 'astra-welcome',
  role: 'assistant',
  content:
    "Hi! I'm **Astra**, your AI assistant from Astras AI. Ask me about our AI websites, mobile apps, custom agents, or anything else—tech, coding, or general knowledge.",
};

export function useAstraChat() {
  const [messages, setMessages] = useState<AstraChatMessage[]>([WELCOME_MESSAGE]);
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const resetChat = () => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setMessages([WELCOME_MESSAGE]);
  };

  const stopGenerating = () => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setMessages((prev) => {
      const last = prev.at(-1);
      if (last && last.role === 'assistant' && !last.content.trim()) {
        return prev.slice(0, -1);
      }
      return prev;
    });
  };

  const ensureWelcome = () => {
    if (messages.length === 0) setMessages([WELCOME_MESSAGE]);
  };

  const runCompletion = async (historyToSend: AstraChatMessage[]) => {
    setIsLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let assistantId: string | null = null;
    try {
      const payloadMessages: ChatMessage[] = historyToSend
        .filter((message) => message.id !== WELCOME_MESSAGE.id && !message.isError)
        .map(({ role, content }) => ({ role, content }));

      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: trimHistory(payloadMessages),
          stream: true,
        }),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      if (!response.ok) {
        const errData = (await response.json().catch(() => null)) as {
          error?: string;
          retryAfter?: number;
          underMaintenance?: boolean;
        } | null;
        const retryHeader = response.headers.get('Retry-After');
        const waitSec =
          typeof errData?.retryAfter === 'number'
            ? errData.retryAfter
            : retryHeader && Number.isFinite(Number(retryHeader))
              ? Number(retryHeader)
              : null;
        const baseMsg =
          errData?.error ||
          (response.status === 429
            ? 'You are sending messages too quickly.'
            : response.status === 503
              ? 'Astra AI is temporarily busy. Please try again shortly.'
              : `HTTP error! status: ${response.status}`);
        const suffix = waitSec && response.status === 429 ? ` Please wait ${waitSec}s.` : '';
        throw new Error(`${baseMsg}${suffix}`);
      }
      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('application/json')) {
        const data = (await response.json()) as { error?: string; response?: string };
        if (controller.signal.aborted) return;
        if (data.error) throw new Error(data.error);
        setMessages((prev) => [
          ...prev,
          {
            id: createMessageId(),
            role: 'assistant',
            content: data.response || "Sorry, I couldn't generate a response.",
          },
        ]);
      } else if (response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';
        const newId = createMessageId();
        assistantId = newId;
        setMessages((prev) => [...prev, { id: newId, role: 'assistant', content: '' }]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) return;
          accumulated += decoder.decode(value, { stream: true });
          const snapshot = accumulated;
          setMessages((prev) =>
            prev.map((msg) => (msg.id === newId ? { ...msg, content: snapshot } : msg))
          );
        }
        accumulated += decoder.decode();

        if (controller.signal.aborted) return;
        if (!accumulated.trim()) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === newId
                ? {
                    ...msg,
                    content: "Sorry, I couldn't generate a response. Please try again.",
                    isError: true,
                  }
                : msg
            )
          );
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const errMessage =
        err instanceof Error && err.message && !err.message.startsWith('HTTP error!')
          ? err.message
          : 'Sorry, I encountered an error. Please try again or reach us at services@astrasai.in.';
      setMessages((prev) => {
        if (!assistantId) {
          return [
            ...prev,
            { id: createMessageId(), role: 'assistant', content: errMessage, isError: true },
          ];
        }
        return prev.map((msg) =>
          msg.id === assistantId
            ? {
                ...msg,
                content: msg.content
                  ? `${msg.content}\n\nThe response was interrupted. Please try again.`
                  : errMessage,
                isError: true,
              }
            : msg
        );
      });
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    }
  };

  const sendMessage = async (text: string): Promise<boolean> => {
    const userQuery = text.trim();
    if (!userQuery || isLoading) return false;
    const newMessages: AstraChatMessage[] = [
      ...messages,
      { id: createMessageId(), role: 'user', content: userQuery },
    ];
    setMessages(newMessages);
    await runCompletion(newMessages);
    return true;
  };

  const regenerate = async () => {
    if (isLoading || messages.length < 2) return;
    const trimmed =
      messages[messages.length - 1].role === 'assistant' ? messages.slice(0, -1) : messages;
    setMessages(trimmed);
    await runCompletion(trimmed);
  };

  return { messages, isLoading, resetChat, stopGenerating, ensureWelcome, sendMessage, regenerate };
}
