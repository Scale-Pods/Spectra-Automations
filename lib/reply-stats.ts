/**
 * Who was contacted and who replied, counted per person. A reply rate is always
 * (contacted people who replied) / (contacted people), from the same messages, so it cannot pass 100%.
 */
export interface MessageLite {
    channel?: string | null;
    direction?: string | null;
    status?: string | null;
    customer_id?: string | null;
    sender_address?: string | null;
    recipient_address?: string | null;
}

export const MESSAGE_LITE_COLUMNS = 'id, channel, direction, status, customer_id, sender_address, recipient_address, sent_or_received_at, created_at';

export const isReply = (m: MessageLite) =>
    String(m.direction || '').toUpperCase() === 'INBOUND' || String(m.status || '').toLowerCase().includes('reply');

/** "Name <a@b.com>" and "a@b.com" are one address; phone numbers compare by their digits. */
function addressKey(a?: string | null): string {
    const s = String(a || '').trim().toLowerCase();
    if (s.includes('@')) return (s.match(/<([^>]+)>/)?.[1] || s).trim();
    return s.replace(/\D/g, '') || s;
}

export function replyStats(messages: MessageLite[]) {
    const other = (m: MessageLite) => addressKey(isReply(m) ? m.sender_address : m.recipient_address);
    // A reply often has no customer_id; borrow it from any message with the same address.
    const owner = new Map<string, string>();
    messages.forEach((m) => {
        const a = other(m);
        if (a && m.customer_id) owner.set(a, m.customer_id);
    });
    const contacted = new Set<string>();
    const replied = new Set<string>();
    messages.forEach((m) => {
        const a = other(m);
        const key = m.customer_id || owner.get(a) || a;
        if (!key) return;
        if (isReply(m)) replied.add(key);
        else if (String(m.direction || '').toUpperCase() === 'OUTBOUND') contacted.add(key);
    });
    const contactedWhoReplied = Array.from(contacted).filter((k) => replied.has(k)).length;
    return {
        contacted: contacted.size,
        replied: replied.size,
        contactedWhoReplied,
        rate: contacted.size ? ((contactedWhoReplied / contacted.size) * 100).toFixed(1) : '0.0',
    };
}
