/** Client helpers for the Outreach Templates API (spec sections 2 and 7), via /api/outreach. */

export interface ApiFail {
    ok: false;
    error_code: string;
    message: string;
    details?: any;
    status?: number;
    [k: string]: any;
}
export type ApiResult<T = any> = (T & { ok: true }) | ApiFail;

export async function outreachCall<T = any>(body: Record<string, any>): Promise<ApiResult<T>> {
    try {
        const res = await fetch('/api/outreach', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            cache: 'no-store',
        });
        const data = await res.json().catch(() => null);
        if (!data) return { ok: false, error_code: 'BAD_RESPONSE', message: `Unexpected response (HTTP ${res.status}).`, status: res.status };
        if (data.ok === false) data.status = res.status;
        return data;
    } catch {
        return { ok: false, error_code: 'NETWORK_ERROR', message: "Couldn't reach the server. Nothing was saved." };
    }
}

export function isAccessDenied(r: ApiFail) {
    return r.error_code === 'UNAUTHORIZED_REVIEWER' || r.error_code === 'REVIEWER_REQUIRED' || r.status === 401 || r.status === 403;
}

/** Access-denied text that includes the server's reason, so it is easy to diagnose. */
export function denyMsg(r: ApiFail) {
    return `You don't have access (${r.error_code}${r.status ? `, HTTP ${r.status}` : ''}): ${r.message}`;
}

const FULL_FORMS: [RegExp, string][] = [
    [/\bamc\b/g, 'annual maintenance contract'],
    [/\bacq\b/g, 'acquisition'],
    [/\bfin\b/g, 'finance'],
    [/\brec\b/g, 'recurring'],
    [/\bac\b/g, 'air conditioning'],
    [/\bwinback dormant 180\b/g, 'win back customers dormant 180 days'],
    [/\bwinback\b/g, 'win back'],
];

/** "AMC_RENEWAL_EXPIRING" -> "Annual maintenance contract renewal expiring" */
export function fullWords(value: string): string {
    let t = String(value || '').replace(/_/g, ' ').trim().toLowerCase();
    for (const [short, full] of FULL_FORMS) t = t.replace(short, full);
    return t.charAt(0).toUpperCase() + t.slice(1);
}

export function readableSequence(id: string): string {
    return fullWords(id.replace(/^SEQ_/, ''));
}

// ---- section 4: client-side checks ----
export interface FieldError { field: string; message: string }

export function validateWhatsapp(field: 'var_2_template' | 'var_3_template', value: string, allowed: string[]): string[] {
    const errs: string[] = [];
    const max = field === 'var_2_template' ? 700 : 200;
    const label = field === 'var_2_template' ? 'The main message' : 'The closing line';
    if (!value.trim()) errs.push(`${label} cannot be empty.`);
    if (/[\r\n\t]/.test(value)) errs.push('Keep it on one line.');
    if (/ {5,}/.test(value)) errs.push('WhatsApp does not allow more than 4 spaces in a row.');
    if (value.length > max) errs.push(`It is ${value.length} characters; the limit is ${max}.`);
    const placeholders = value.match(/\{\{[^{}]*\}\}/g) || [];
    for (const p of placeholders) {
        const name = p.slice(2, -2).trim();
        if (name === 'first_name') errs.push('The greeting already uses the first name.');
        else if (!allowed.includes(name)) errs.push(`{{${name}}} is not allowed in this step.`);
    }
    if (/[{}]/.test(value.replace(/\{\{[^{}]*\}\}/g, ''))) errs.push('There is a { or } that is not part of a complete {{field}}.');
    if (field === 'var_3_template' && /^\s*(please|contact|our)\b/i.test(value)) errs.push('Start with a word like "team".');
    return errs;
}

export function validateEmail(field: 'subject_template' | 'body_template' | 'delay_days', value: any, step: number): string[] {
    const errs: string[] = [];
    if (field === 'subject_template') {
        const v = String(value ?? '');
        if (/[\r\n]/.test(v)) errs.push('Keep the subject on one line.');
        if (v.length > 150) errs.push(`It is ${v.length} characters; the limit is 150.`);
        if (step === 1 && !v.trim()) errs.push('The first email needs a subject.');
    } else if (field === 'body_template') {
        const v = String(value ?? '');
        if (!v.trim()) errs.push('The body cannot be empty.');
        if (v.length > 5000) errs.push(`It is ${v.length} characters; the limit is 5000.`);
        const ph = v.match(/\{\{[^{}]*\}\}/g) || [];
        if (ph.some((p) => !/^\{\{\s*firstName\s*(\|[^{}|]*)?\}\}$/.test(p))) errs.push('Only {{firstName}} can be used.');
    } else {
        const n = Number(value);
        if (value === '' || value === null || !Number.isInteger(n) || n < 0 || n > 366) errs.push('The wait must be a whole number of days from 0 to 366.');
    }
    return errs;
}

export function fmtDate(iso?: string | null) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
