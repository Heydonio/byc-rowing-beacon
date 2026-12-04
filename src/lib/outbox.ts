import { StoreError, type AshoreChecks, type EndRequest, type Store } from "./store";
import type { Ping, Session } from "./types";

/**
 * Everything the rower's phone sends to shore goes through this queue, which lives
 * in localStorage. If signal drops in the Bristol Channel, items wait here and are
 * sent in order, in batches, the moment a request succeeds again. Each item has its
 * own id, so a retry after a half-finished upload never creates duplicates.
 */

export type OutboxItem =
  | { kind: "session"; session: Session }
  | { kind: "ping"; ping: Ping }
  | { kind: "end"; end: EndRequest }
  | { kind: "checks"; checks: AshoreChecks };

export interface FlushResult {
  ok: boolean;
  error?: string;
  permanent?: boolean;
}

const KEY = "byc.outbox";
const MAX_BATCH = 200;

function load(): OutboxItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  } catch {
    return [];
  }
}

function save(items: OutboxItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function enqueue(item: OutboxItem) {
  const items = load();
  items.push(item);
  save(items);
}

export const pendingCount = () => load().length;
export const pendingPingCount = () => load().filter((i) => i.kind === "ping").length;

let inFlight: Promise<FlushResult> | null = null;
let queued: Promise<FlushResult> | null = null;

/**
 * Sends everything waiting, oldest first. If a send is already running, one more pass is
 * chained after it, so an item added mid-send is never left behind until the next retry.
 */
export function flushOutbox(store: Store): Promise<FlushResult> {
  if (inFlight) {
    if (!queued) {
      queued = inFlight.then(() => {
        queued = null;
        return flushOutbox(store);
      });
    }
    return queued;
  }
  inFlight = drain(store).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function drain(store: Store): Promise<FlushResult> {
  try {
    for (;;) {
      const items = load();
      if (!items.length) return { ok: true };
      const head = items[0];
      let sent = 1;
      if (head.kind === "ping") {
        const batch: Ping[] = [];
        for (const it of items) {
          if (it.kind !== "ping" || batch.length >= MAX_BATCH) break;
          batch.push(it.ping);
        }
        await store.insertPings(batch);
        sent = batch.length;
      } else if (head.kind === "session") {
        await store.upsertSession(head.session);
      } else if (head.kind === "end") {
        await store.endSession(head.end);
      } else {
        await store.saveAshoreChecks(head.checks);
      }
      // Only ever appended to while we were away, so the first `sent` items are the ones just sent.
      save(load().slice(sent));
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Send failed",
      permanent: e instanceof StoreError ? e.permanent : false,
    };
  }
}
