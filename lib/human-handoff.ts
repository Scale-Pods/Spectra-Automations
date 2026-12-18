/**
 * Human handoff (pause AI) — shared types, rule and client helpers.
 * Spec: "Spectra human handoff: frontend and outreach integration spec".
 *
 * State lives in five nullable columns on public.customers:
 *   human_handoff_mode ('SUSPENDED' | 'PERMANENT' | NULL), human_handoff_until,
 *   human_handoff_at, human_handoff_by, human_handoff_reason.
 */

export type HandoffMode = 'SUSPENDED' | 'PERMANENT' | null;

export const HANDOFF_COLUMNS =
    'human_handoff_mode, human_handoff_until, human_handoff_at, human_handoff_by, human_handoff_reason';

export interface HandoffRow {
    human_handoff_mode?: string | null;
    human_handoff_until?: string | null;
    human_handoff_at?: string | null;
    human_handoff_by?: string | null;
    human_handoff_reason?: string | null;
}

export interface HandoffState {
    mode: HandoffMode;
    until: string | null;
    at: string | null;
    by: string | null;
    reason: string | null;
    /** Evaluated on the server with the spec rule — never from the browser clock. */
    active: boolean;
}

export const NO_HANDOFF: HandoffState = {
    mode: null,
    until: null,
    at: null,
    by: null,
    reason: null,
    active: false,
};

/**
 * Spec section 2:
 *   COALESCE(mode = 'PERMANENT' OR (mode = 'SUSPENDED' AND until > NOW()), false)
 * `nowMs` must come from the server (API routes only).
 */
export function evaluateHandoffActive(row: HandoffRow | null | undefined, nowMs: number): boolean {
    if (!row) return false;
    if (row.human_handoff_mode === 'PERMANENT') return true;
    if (row.human_handoff_mode === 'SUSPENDED' && row.human_handoff_until) {
        const until = new Date(row.human_handoff_until).getTime();
        return !isNaN(until) && until > nowMs;
    }
    return false;
}

export function toHandoffState(row: HandoffRow | null | undefined, nowMs: number = Date.now()): HandoffState {
    if (!row) return NO_HANDOFF;
    const mode =
        row.human_handoff_mode === 'PERMANENT' || row.human_handoff_mode === 'SUSPENDED'
            ? row.human_handoff_mode
            : null;
    return {
        mode,
        until: row.human_handoff_until ?? null,
        at: row.human_handoff_at ?? null,
        by: row.human_handoff_by ?? null,
        reason: row.human_handoff_reason ?? null,
        active: evaluateHandoffActive(row, nowMs),
    };
}

/** Show handoff times in Dubai time (UTC+4). */
export function formatDubai(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return (
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Dubai',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }).format(d) + ' (Dubai)'
    );
}

export type HandoffAction = 'SUSPEND' | 'PERMANENT' | 'RESUME';

export interface HandoffActionInput {
    customer_id: string;
    action: HandoffAction;
    /** Days for SUSPEND (default 7). */
    days?: number;
    reason?: string;
}

export async function fetchHandoffState(params: {
    customer_id?: string | null;
    phone?: string | null;
    email?: string | null;
}): Promise<{ customer_id: string | null; handoff: HandoffState } | null> {
    const qs = new URLSearchParams();
    if (params.customer_id) qs.set('customer_id', params.customer_id);
    if (params.phone) qs.set('phone', params.phone);
    if (params.email) qs.set('email', params.email);
    if (!qs.toString()) return null;
    try {
        const res = await fetch(`/api/human-handoff?${qs.toString()}`, { cache: 'no-store' });
        if (!res.ok) return null;
        const data = await res.json();
        if (!data?.success) return null;
        return { customer_id: data.customer_id ?? null, handoff: data.handoff ?? NO_HANDOFF };
    } catch {
        return null;
    }
}

export async function runHandoffAction(
    input: HandoffActionInput
): Promise<{ success: boolean; handoff?: HandoffState; error?: string }> {
    try {
        const res = await fetch('/api/human-handoff', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
            return { success: false, error: data?.error || `Request failed (HTTP ${res.status})` };
        }
        return { success: true, handoff: data.handoff };
    } catch (err: any) {
        return { success: false, error: err?.message || 'Network error' };
    }
}
