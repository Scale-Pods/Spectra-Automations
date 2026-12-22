/**
 * Simple failed-login limiter, per email and per IP.
 * Kept in memory, so on serverless hosting each running instance counts on its own.
 * It slows guessing down a lot; for a hard guarantee move the counters to the database.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_EMAIL = 5;
const MAX_PER_IP = 20;

type Entry = { count: number; first: number };
const byEmail = new Map<string, Entry>();
const byIp = new Map<string, Entry>();

function current(map: Map<string, Entry>, key: string, now: number): Entry | null {
    const e = map.get(key);
    if (!e) return null;
    if (now - e.first > WINDOW_MS) {
        map.delete(key);
        return null;
    }
    return e;
}

function prune(map: Map<string, Entry>, now: number) {
    if (map.size < 5000) return;
    for (const [k, v] of map) if (now - v.first > WINDOW_MS) map.delete(k);
}

/** Returns minutes to wait if this email or IP is locked, else 0. */
export function lockedMinutes(email: string, ip: string): number {
    const now = Date.now();
    const a = current(byEmail, email, now);
    const b = current(byIp, ip, now);
    let wait = 0;
    if (a && a.count >= MAX_PER_EMAIL) wait = Math.max(wait, a.first + WINDOW_MS - now);
    if (b && b.count >= MAX_PER_IP) wait = Math.max(wait, b.first + WINDOW_MS - now);
    return wait > 0 ? Math.ceil(wait / 60000) : 0;
}

export function recordFailure(email: string, ip: string) {
    const now = Date.now();
    prune(byEmail, now);
    prune(byIp, now);
    for (const [map, key] of [[byEmail, email], [byIp, ip]] as const) {
        const e = current(map, key, now);
        if (e) e.count += 1;
        else map.set(key, { count: 1, first: now });
    }
}

export function recordSuccess(email: string) {
    byEmail.delete(email);
}
