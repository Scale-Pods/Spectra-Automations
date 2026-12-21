/** Client helpers + types for the Staff Chat API (spec section 8), via /api/staff-chat. */

export type ChatChannel = 'WHATSAPP' | 'EMAIL';
export type ChatStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED' | string;

export interface ChatMessage {
    id: string;
    channel: ChatChannel;
    direction?: string;
    status: ChatStatus;
    from: 'CUSTOMER' | 'STAFF' | 'AUTOMATION';
    staff?: string | null;
    at: string;
    subject?: string | null;
    text: string;
    has_html?: boolean;
    sender?: string | null;
    recipient?: string | null;
    attachments?: any[];
    error?: string | null;
    /** client-only */
    optimistic?: boolean;
}

export interface ChatHandoff {
    installed?: boolean;
    active: boolean;
    mode?: string | null;
    until?: string | null;
    since?: string | null;
    by?: string | null;
    reason?: string | null;
}

export interface ChatState {
    customer: {
        customer_id: string;
        customer_name?: string | null;
        first_name?: string | null;
        phone_e164?: string | null;
        email?: string | null;
    };
    handoff: ChatHandoff;
    can_send: boolean;
    reply_channel: { channel: 'whatsapp' | 'email' | null; reason: string };
    whatsapp: {
        phone?: string | null;
        window?: { open: boolean; last_customer_message_at?: string | null; closes_at?: string | null };
        can_send: boolean;
    };
    email: {
        address?: string | null;
        can_reply_in_thread: boolean;
        reply_subject?: string | null;
        last_customer_email_at?: string | null;
        opted_out: boolean;
        unsubscribed?: boolean;
        can_send: boolean;
    };
    messages: ChatMessage[];
    has_more: boolean;
    next_before: string | null;
    test_only?: boolean;
}

export interface ApiError {
    ok: false;
    error_code: string;
    message: string;
    details?: any;
}

async function call<T>(body: Record<string, any>): Promise<(T & { ok: true }) | ApiError> {
    try {
        const res = await fetch('/api/staff-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            cache: 'no-store',
        });
        const data = await res.json().catch(() => null);
        if (!data) {
            return { ok: false, error_code: 'BAD_RESPONSE', message: `Unexpected response (HTTP ${res.status}).` };
        }
        return data;
    } catch {
        return { ok: false, error_code: 'NETWORK_ERROR', message: "Couldn't reach the server. Nothing was sent." };
    }
}

export function getChat(customerId: string, opts: { limit?: number; before?: string } = {}) {
    return call<ChatState>({
        action: 'GET_CHAT',
        customer_id: customerId,
        limit: opts.limit ?? 50,
        ...(opts.before ? { before: opts.before } : {}),
    });
}

export interface SendInput {
    customer_id: string;
    channel: 'auto' | 'whatsapp' | 'email';
    text: string;
    subject?: string;
    new_thread?: boolean;
    acknowledge_opt_out?: boolean;
    client_message_id: string;
}

export function sendMessage(input: SendInput) {
    return call<{ sent?: boolean; duplicate?: boolean; message?: any }>({
        action: 'SEND_MESSAGE',
        ...input,
    });
}

export function newClientMessageId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}
