/**
 * Veyskill Capacity Control Core.
 * Provides sliding-window admission rate limiting, distributed leases,
 * atomic seat counters, bounded outbound semaphores (LLM / media imports),
 * and fast-trip circuit breakers.
 *
 * Uses distributed KV REST (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)
 * when configured, falling back to bounded process-local state in dev/CI.
 */
import type { NextRequest } from "next/server";

const KV_URL = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "") || "";
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || "";

export const MAX_CONCURRENT_LLM = 40;
export const MAX_CONCURRENT_YT_IMPORT = 15;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface RateLimitPolicy {
  bucket: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}

// Process-local fallback stores (bounded to prevent memory leaks)
const localWindows = new Map<string, number[]>();
const localLocks = new Map<string, number>();
const localCounters = new Map<string, { value: number; expiresAt: number }>();
const localSets = new Map<string, { members: Set<string>; expiresAt: number }>();
const localKvValues = new Map<string, { value: string; expiresAt: number }>();
const semaphores = new Map<string, number>();
const circuits = new Map<
  string,
  { failures: number; openUntilMs: number; samples: number[]; lastResetMs: number }
>();

function pruneMapIfLarge<K, V>(map: Map<K, V>, maxSize = 5000): void {
  if (map.size <= maxSize) return;
  const toDelete = Math.ceil(maxSize * 0.25);
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed += 1;
    if (removed >= toDelete) break;
  }
}

export function hasDistributedKv(): boolean {
  return Boolean(KV_URL && KV_TOKEN);
}

async function kvPipeline(commands: ReadonlyArray<ReadonlyArray<string | number>>): Promise<Array<{ result: unknown; error?: string }> | null> {
  if (!KV_URL || !KV_TOKEN) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    const res = await fetch(`${KV_URL}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KV_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as Array<{ result: unknown; error?: string }>;
  } catch {
    return null;
  }
}

export function getClientIp(req: Request | NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown-ip";
}

export async function checkRateLimit(policy: RateLimitPolicy): Promise<RateLimitResult> {
  const nowMs = Date.now();
  const windowMs = policy.windowSeconds * 1000;
  const key = `vs:rl:${policy.bucket}:${policy.identifier}`;

  if (hasDistributedKv()) {
    const member = `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    const minScore = nowMs - windowMs;
    const pre = await kvPipeline([
      ["ZREMRANGEBYSCORE", key, 0, minScore],
      ["ZCARD", key],
      ["ZRANGE", key, 0, 0, "WITHSCORES"],
    ]);
    if (pre && pre.length >= 2 && typeof pre[1].result === "number") {
      const currentCount = pre[1].result;
      const rangeArr = Array.isArray(pre[2]?.result) ? (pre[2].result as unknown[]) : [];
      const oldestScore = rangeArr.length >= 2 ? Number(rangeArr[1]) : NaN;
      const resetAtMs = Number.isFinite(oldestScore) ? oldestScore + windowMs : nowMs + windowMs;
      if (currentCount >= policy.limit) {
        return {
          allowed: false,
          remaining: 0,
          resetAtMs,
          retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
        };
      }

      const addOut = await kvPipeline([
        ["ZADD", key, nowMs, member],
        ["ZCARD", key],
        ["PEXPIRE", key, windowMs + 1000],
      ]);
      if (addOut && addOut.length >= 2 && typeof addOut[1].result === "number") {
        const afterCount = addOut[1].result;
        if (afterCount > policy.limit) {
          await kvPipeline([["ZREM", key, member]]);
          return {
            allowed: false,
            remaining: 0,
            resetAtMs,
            retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
          };
        }
        return {
          allowed: true,
          remaining: Math.max(0, policy.limit - afterCount),
          resetAtMs: nowMs + windowMs,
          retryAfterSeconds: 0,
        };
      }
    }
  }

  // Bounded local sliding window fallback
  pruneMapIfLarge(localWindows);
  const cutoff = nowMs - windowMs;
  const existing = (localWindows.get(key) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= policy.limit) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    localWindows.set(key, existing);
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: oldest + windowMs,
      retryAfterSeconds,
    };
  }
  existing.push(nowMs);
  localWindows.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, policy.limit - existing.length),
    resetAtMs: nowMs + windowMs,
    retryAfterSeconds: 0,
  };
}

export async function acquireDistributedLock(
  lockKey: string,
  ttlSeconds = 20
): Promise<boolean> {
  const fullKey = `vs:lock:${lockKey}`;
  if (hasDistributedKv()) {
    const out = await kvPipeline([["SET", fullKey, "1", "NX", "EX", ttlSeconds]]);
    if (out && out[0]) {
      return out[0].result === "OK";
    }
  }
  pruneMapIfLarge(localLocks);
  const nowMs = Date.now();
  const currentExp = localLocks.get(fullKey) ?? 0;
  if (currentExp > nowMs) return false;
  localLocks.set(fullKey, nowMs + ttlSeconds * 1000);
  return true;
}

export async function releaseDistributedLock(lockKey: string): Promise<void> {
  const fullKey = `vs:lock:${lockKey}`;
  if (hasDistributedKv()) {
    await kvPipeline([["DEL", fullKey]]);
  }
  localLocks.delete(fullKey);
}

/**
 * Atomic seat slot reservation for cohorts with seatLimit > 25.
 * Never locks Firestore counter shards during classroom join storms.
 */
export async function reserveSeatSlot(
  institutionId: string,
  seatLimit: number,
  currentKnownCount: number
): Promise<{ reserved: boolean; usedFallback: boolean }> {
  if (seatLimit <= 0) return { reserved: true, usedFallback: true };
  const key = `vs:seats:${institutionId}`;

  if (hasDistributedKv()) {
    const seeded = Math.max(0, Math.floor(currentKnownCount));
    const init = await kvPipeline([
      ["SET", key, seeded, "NX", "EX", 86400],
      ["INCR", key],
    ]);
    if (init && init[1] && typeof init[1].result === "number") {
      const nextCount = init[1].result;
      if (nextCount > seatLimit) {
        await kvPipeline([["DECR", key]]);
        return { reserved: false, usedFallback: false };
      }
      return { reserved: true, usedFallback: false };
    }
  }

  pruneMapIfLarge(localCounters);
  const nowMs = Date.now();
  const entry = localCounters.get(key);
  const base =
    entry && entry.expiresAt > nowMs
      ? entry.value
      : Math.max(0, Math.floor(currentKnownCount));
  const next = base + 1;
  if (next > seatLimit) {
    return { reserved: false, usedFallback: true };
  }
  localCounters.set(key, { value: next, expiresAt: nowMs + 86400_000 });
  return { reserved: true, usedFallback: true };
}

export async function releaseSeatSlot(institutionId: string): Promise<void> {
  const key = `vs:seats:${institutionId}`;
  if (hasDistributedKv()) {
    await kvPipeline([["DECR", key]]);
  }
  const entry = localCounters.get(key);
  if (entry && entry.value > 0) {
    entry.value -= 1;
  }
}

export async function syncSeatSlotCount(
  institutionId: string,
  exactCount: number
): Promise<void> {
  const key = `vs:seats:${institutionId}`;
  const clean = Math.max(0, Math.floor(exactCount));
  if (hasDistributedKv()) {
    await kvPipeline([["SET", key, clean, "EX", 86400]]);
  }
  localCounters.set(key, { value: clean, expiresAt: Date.now() + 86400_000 });
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const fullKey = `vs:cache:${key}`;
  if (hasDistributedKv()) {
    const out = await kvPipeline([["GET", fullKey]]);
    const raw = out?.[0]?.result;
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    }
  }
  const local = localKvValues.get(fullKey);
  if (local && local.expiresAt > Date.now()) {
    try {
      return JSON.parse(local.value) as T;
    } catch {
      return null;
    }
  }
  return null;
}

export async function kvSetJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const fullKey = `vs:cache:${key}`;
  const serialized = JSON.stringify(value);
  if (hasDistributedKv()) {
    await kvPipeline([["SET", fullKey, serialized, "EX", ttlSeconds]]);
  }
  pruneMapIfLarge(localKvValues);
  localKvValues.set(fullKey, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function kvDel(key: string): Promise<void> {
  const fullKey = `vs:cache:${key}`;
  if (hasDistributedKv()) {
    await kvPipeline([["DEL", fullKey]]);
  }
  localKvValues.delete(fullKey);
}

/**
 * Lightweight active viewer counter for course rooms (replaces O(N^2) RTDB full-node presence).
 */
export async function recordCoursePresencePing(
  courseSlug: string,
  sessionId: string
): Promise<number> {
  const bucket = Math.floor(Date.now() / 60_000);
  const safeSlug = courseSlug.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  const safeSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const currentKey = `vs:pres:${safeSlug}:${bucket}`;
  const prevKey = `vs:pres:${safeSlug}:${bucket - 1}`;

  if (hasDistributedKv()) {
    const out = await kvPipeline([
      ["PFADD", currentKey, safeSession],
      ["EXPIRE", currentKey, 180],
      ["PFCOUNT", currentKey, prevKey],
    ]);
    const count = out?.[2]?.result;
    if (typeof count === "number") {
      return Math.max(1, count);
    }
  }

  pruneMapIfLarge(localSets);
  const nowMs = Date.now();
  let cur = localSets.get(currentKey);
  if (!cur || cur.expiresAt <= nowMs) {
    cur = { members: new Set(), expiresAt: nowMs + 180_000 };
    localSets.set(currentKey, cur);
  }
  cur.members.add(safeSession);
  const union = new Set<string>(cur.members);
  const prev = localSets.get(prevKey);
  if (prev && prev.expiresAt > nowMs) {
    for (const m of prev.members) union.add(m);
  }
  return Math.max(1, union.size);
}

export function tryAcquireSemaphore(name: string, maxConcurrent: number): boolean {
  const active = semaphores.get(name) ?? 0;
  if (active >= maxConcurrent) return false;
  semaphores.set(name, active + 1);
  return true;
}

export function releaseSemaphore(name: string): void {
  const active = semaphores.get(name) ?? 0;
  if (active <= 1) semaphores.delete(name);
  else semaphores.set(name, active - 1);
}

export function isCircuitOpen(name: string): boolean {
  const state = circuits.get(name);
  if (!state) return false;
  if (state.openUntilMs > Date.now()) return true;
  if (state.openUntilMs > 0 && state.openUntilMs <= Date.now()) {
    state.openUntilMs = 0;
    state.failures = 0;
    state.samples = [];
  }
  return false;
}

export function recordCircuitOutcome(
  name: string,
  latencyMs: number,
  failed: boolean
): void {
  const nowMs = Date.now();
  let state = circuits.get(name);
  if (!state || nowMs - state.lastResetMs > 30_000) {
    state = { failures: 0, openUntilMs: 0, samples: [], lastResetMs: nowMs };
    circuits.set(name, state);
  }
  state.samples.push(latencyMs);
  if (state.samples.length > 40) state.samples.shift();
  if (failed) state.failures += 1;

  if (state.samples.length >= 10) {
    const errorRate = state.failures / state.samples.length;
    const sorted = [...state.samples].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
    if (errorRate > 0.05 || p95 > 1200) {
      state.openUntilMs = nowMs + 30_000;
    }
  }
}

export function recordCircuitSuccess(name: string, latencyMs = 0): void {
  recordCircuitOutcome(name, latencyMs, false);
}

export function recordCircuitFailure(name: string, latencyMs = 0): void {
  recordCircuitOutcome(name, latencyMs, true);
}
