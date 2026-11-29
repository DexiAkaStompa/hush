/*
 * Adapted from Cipherline Desktop's useMessagePagination.ts.
 * Copyright 2026 Cipherline LLC. SPDX-License-Identifier: Apache-2.0
 * Modified for Hush on 2026-11-29: Hush message shape and server history paging.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { compareMessageOrder, type MessageOrderKey } from "./chat-experience";
import type { DecryptedMessage } from "./workspace";

export const VISIBLE_MESSAGE_PAGE_SIZE = 40;
export function messageWindowStart(rows: readonly MessageOrderKey[], anchor: MessageOrderKey | null) {
  const tail = Math.max(0, rows.length - VISIBLE_MESSAGE_PAGE_SIZE);
  if (!anchor) return tail;
  const exact = rows.findIndex(row => row.id === anchor.id);
  if (exact !== -1) return exact;
  const next = rows.findIndex(row => compareMessageOrder(row, anchor) >= 0);
  return next === -1 ? tail : Math.min(next, tail);
}

export function useMessagePagination(messages: DecryptedMessage[], conversationId: string | null) {
  const [state, setState] = useState<{ conversationId: string | null; anchor: MessageOrderKey } | null>(null);
  const anchor = state && state.conversationId === conversationId ? state.anchor : null;
  useEffect(() => { setState(null); }, [conversationId]);
  const start = useMemo(() => messageWindowStart(messages, anchor), [messages, anchor]);
  const displayed = useMemo(() => start ? messages.slice(start) : messages, [messages, start]);

  const setAnchor = useCallback((message: MessageOrderKey) => {
    setState({ conversationId, anchor: { id: message.id, createdAt: message.createdAt } });
  }, [conversationId]);

  const freeze = () => {
    if (!anchor && messages[start]) setAnchor(messages[start]);
  };
  const loadMore = () => {
    const message = messages[Math.max(0, start - VISIBLE_MESSAGE_PAGE_SIZE)];
    if (message) setAnchor(message);
  };
  const include = (message: MessageOrderKey) => {
    const first = messages[start];
    if (!first || compareMessageOrder(message, first) >= 0) return;
    const index = messages.findIndex(row => row.id === message.id);
    setAnchor(index === -1 ? message : messages[Math.max(0, index - VISIBLE_MESSAGE_PAGE_SIZE)]);
  };
  const reset = () => setState(null);

  return { displayed, hasMore: start > 0, freeze, loadMore, include, setAnchor, reset };
}
