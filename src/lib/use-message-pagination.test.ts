import { expect, test } from "vitest";
import { messageWindowStart, VISIBLE_MESSAGE_PAGE_SIZE } from "./use-message-pagination";

const messages = Array.from({ length: 200 }, (_, index) => ({
  id: String(index).padStart(3, "0"),
  createdAt: new Date(Date.UTC(2026, 10, 29, 12, index)).toISOString(),
}));

test("opens at the latest page even with older messages loaded", () => {
  expect(messageWindowStart(messages, null)).toBe(messages.length - VISIBLE_MESSAGE_PAGE_SIZE);
  expect(messageWindowStart(messages.slice(0, 4), null)).toBe(0);
});

test("inserting messages above or below an anchor keeps the same first message", () => {
  const anchor = messages[150];
  const older = { id: "older", createdAt: "2026-11-28T12:00:00.000Z" };
  const newer = { id: "newer", createdAt: "2026-11-30T12:00:00.000Z" };
  const expanded = [older, ...messages, newer];
  expect(expanded[messageWindowStart(expanded, anchor)]).toBe(anchor);
});

test("a deleted anchor advances to the next message at the same timestamp", () => {
  const anchor = { ...messages[50], id: "049" };
  expect(messages[messageWindowStart(messages, { ...anchor, id: "049.5" })]).toBe(messages[50]);
  expect(messageWindowStart(messages, { id: "gone", createdAt: "2026-12-01T12:00:00.000Z" })).toBe(160);
});
