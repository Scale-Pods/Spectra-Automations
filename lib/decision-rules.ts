/**
 * The live decision rules (public.decision_rules) and the exact customer columns each one reads,
 * so the screen can show the real condition and the real numbers instead of generic text.
 * Thresholds mirror the rule definitions; if a rule changes in the database, update it here.
 */

export const DECISION_FACT_COLUMNS = [
    'is_opted_out', 'email', 'phone_e164',
    'active_job_count', 'latest_job_id', 'latest_job_ref', 'latest_job_status_text', 'latest_job_updated_on',
    'has_overdue_invoice', 'overdue_invoice_count', 'latest_overdue_invoice_id', 'latest_overdue_invoice_balance_amount', 'latest_overdue_invoice_due_date',
    'finance_check', 'finance_invoice_ref', 'finance_invoice_balance', 'finance_invoice_due_date', 'finance_verified_count',
    'finance_job_id', 'finance_job_status_text', 'finance_job_completed_date',
    'total_outstanding_balance', 'eworks_invoices_synced_at', 'has_ac_service_history',
    'has_pending_quote', 'pending_quote_count', 'latest_pending_quote_id', 'latest_pending_quote_total', 'latest_pending_quote_date', 'latest_pending_quote_expiry_date',
    'has_amc', 'amc_status', 'amc_expiry_date', 'amc_source_job_id', 'has_amc_quote', 'latest_amc_quote_id', 'latest_amc_quote_date', 'latest_amc_quote_status',
    'completed_job_count', 'last_ac_service_date', 'last_service_date', 'latest_quoted_service_category', 'latest_job_completed_date',
    'latest_quote_id', 'latest_quote_ref', 'latest_quote_total', 'latest_quote_status_text', 'latest_quote_date',
];

export type Facts = Record<string, any>;

export interface RuleCheck {
    /** true / false from today's data, null when the needed data is missing */
    met: boolean | null;
    /** what the rule requires, in plain words */
    needs: string;
    /** what this lead actually has */
    proof: string;
}

export interface RuleDef {
    title: string;
    /** a suppression rule stops outreach; the others pick what to send */
    blocks?: boolean;
    check: (f: Facts, now: Date) => RuleCheck;
    /** further [label, value] lines to show under the proof */
    extra?: (f: Facts) => [string, string][];
}

const DAY = 86_400_000;
const has = (v: any) => v !== null && v !== undefined && v !== '';
const num = (v: any) => (has(v) && !isNaN(Number(v)) ? Number(v) : null);
const when = (v: any): Date | null => {
    if (!has(v)) return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
};
const daysSince = (v: any, now: Date): number | null => {
    const d = when(v);
    return d ? Math.floor((now.getTime() - d.getTime()) / DAY) : null;
};
const dateText = (v: any) => {
    const d = when(v);
    return d ? d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'unknown date';
};
const aed = (v: any) => `AED ${Number(num(v) ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/** days since the last service: today minus (last_service_date, else latest_job_completed_date) */
export function daysSinceLastService(f: Facts, now: Date): number | null {
    return daysSince(f.last_service_date ?? f.latest_job_completed_date, now);
}
/** Same test as the decision engine. */
const isAcCustomer = (f: Facts) =>
    f.has_ac_service_history === true || String(f.latest_quoted_service_category || '').trim().toUpperCase() === 'AC';

/** The job reference staff know ("SW/6177"); the eWorks internal id only while the reference is missing. */
export function jobLabel(f: Facts, id: any = f.latest_job_id): string {
    return has(f.latest_job_ref) && String(id) === String(f.latest_job_id) ? String(f.latest_job_ref) : `eWorks ID #${id ?? '?'}`;
}

export const FINANCE_CHECK_LABEL: Record<string, string> = {
    VERIFIED: 'Verified against a completed job',
    JOB_NOT_COMPLETED: 'Job not completed yet',
    JOB_NOT_FOUND: 'Job not found',
    NO_JOB_ON_INVOICE: 'No job on the invoice',
};

/** "AED 1,200, due 3 Nov 2026" for the verified invoice, or '' when it is not verified. */
export function overdueSummary(f: Facts): string {
    if (f.finance_check !== 'VERIFIED' || num(f.finance_invoice_balance) === null) return '';
    return `${aed(f.finance_invoice_balance)}${when(f.finance_invoice_due_date) ? `, due ${dateText(f.finance_invoice_due_date)}` : ''}`;
}

const unknown = (needs: string): RuleCheck => ({ met: null, needs, proof: 'The data needed to check this is not available.' });

export const DECISION_RULES: Record<string, RuleDef> = {
    SUPP_HARD_OPTOUT: {
        title: 'Customer opted out', blocks: true,
        check: (f) => {
            const needs = 'The customer has opted out of messages.';
            if (!('is_opted_out' in f)) return unknown(needs);
            return { met: f.is_opted_out === true, needs, proof: f.is_opted_out ? 'Opted out, so outreach is blocked.' : 'Not opted out.' };
        },
    },
    SUPP_HARD_UNREACHABLE: {
        title: 'No way to reach the customer', blocks: true,
        check: (f) => {
            const needs = 'No email and no phone number on file.';
            if (!('email' in f) && !('phone_e164' in f)) return unknown(needs);
            const none = !has(f.email) && !has(f.phone_e164);
            return { met: none, needs, proof: none ? 'No email and no phone on file.' : `On file: ${[f.email, f.phone_e164].filter(has).join(' and ')}.` };
        },
    },
    SUPP_OPERATIONAL_ACTIVE_JOB: {
        title: 'Has an ongoing job', blocks: true,
        check: (f, now) => {
            const needs = 'An active job updated in the last 90 days.';
            if (!('active_job_count' in f)) return unknown(needs);
            const age = daysSince(f.latest_job_updated_on, now);
            const met = (num(f.active_job_count) ?? 0) > 0 && age !== null && age < 90;
            return {
                met,
                needs,
                proof: has(f.latest_job_id)
                    ? `Job ${jobLabel(f)}${has(f.latest_job_status_text) ? ` (${f.latest_job_status_text})` : ''}, updated ${age ?? '?'} days ago${age !== null ? (age < 90 ? ' (under 90)' : ' (over 90, so it is ignored)') : ''}.`
                    : 'No active job.',
            };
        },
    },
    FIN_OVERDUE_COLLECTION: {
        title: 'Overdue invoice to collect',
        extra: (f) => {
            const synced = when(f.eworks_invoices_synced_at);
            return [
                ['Payment check', FINANCE_CHECK_LABEL[String(f.finance_check)] || 'Not checked yet'],
                ['Total owed', num(f.total_outstanding_balance) === null ? 'not available' : aed(f.total_outstanding_balance)],
                ['Last checked in eWorks', synced ? synced.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'not available'],
            ];
        },
        check: (f) => {
            const needs = 'An overdue invoice of at least AED 50, confirmed against a completed job.';
            if (!('finance_check' in f)) return unknown(needs);
            const verified = f.finance_check === 'VERIFIED';
            const bal = num(f.finance_invoice_balance);
            const parts: string[] = [];
            if (has(f.finance_invoice_ref)) parts.push(`Invoice ${f.finance_invoice_ref}: ${bal === null ? 'balance not available' : `${aed(bal)} unpaid`}, due ${dateText(f.finance_invoice_due_date)}.`);
            if (has(f.finance_job_id)) parts.push(`Job ${jobLabel(f, f.finance_job_id)}${has(f.finance_job_status_text) ? ` (${f.finance_job_status_text})` : ''}${when(f.finance_job_completed_date) ? `, completed ${dateText(f.finance_job_completed_date)}` : ''}.`);
            if (verified && (num(f.finance_verified_count) ?? 0) > 1) parts.push(`1 of ${f.finance_verified_count} such invoices.`);
            if (!verified) parts.push('The job link is not confirmed.');
            return { met: verified ? bal !== null && bal >= 50 : null, needs, proof: parts.join(' ') };
        },
    },
    OPP_PENDING_QUOTE: {
        title: 'Quote waiting for a reply',
        check: (f, now) => {
            const needs = 'A pending quote sent in the last 30 days, or expired no more than 7 days ago.';
            if (!('has_pending_quote' in f)) return unknown(needs);
            const age = daysSince(f.latest_pending_quote_date, now);
            const expiredAgo = f.latest_pending_quote_expiry_date ? daysSince(f.latest_pending_quote_expiry_date, now) : null;
            const met = f.has_pending_quote === true && ((age !== null && age <= 30) || (expiredAgo !== null && expiredAgo >= 0 && expiredAgo <= 7));
            return {
                met,
                needs,
                proof: f.has_pending_quote
                    ? `Quote #${f.latest_pending_quote_id ?? '?'} for ${aed(f.latest_pending_quote_total)}, sent ${dateText(f.latest_pending_quote_date)}${age !== null ? ` (${age} days ago)` : ''}, expires ${dateText(f.latest_pending_quote_expiry_date)}.`
                    : 'No pending quote.',
            };
        },
    },
    CONTRACT_AMC_RENEWAL: {
        title: 'Annual maintenance contract renewal',
        check: (f) => {
            const needs = 'An AMC, or an AMC quote on file.';
            if (!('has_amc' in f) && !('has_amc_quote' in f)) return unknown(needs);
            const met = f.has_amc === true || f.has_amc_quote === true;
            const parts: string[] = [];
            if (f.has_amc) parts.push(`AMC ${has(f.amc_status) ? `(${f.amc_status}) ` : ''}expires ${dateText(f.amc_expiry_date)}${has(f.amc_source_job_id) ? `, job ${jobLabel(f, f.amc_source_job_id)}` : ''}`);
            if (f.has_amc_quote) parts.push(`AMC quote #${f.latest_amc_quote_id ?? '?'}${has(f.latest_amc_quote_status) ? ` (${f.latest_amc_quote_status})` : ''}, ${dateText(f.latest_amc_quote_date)}`);
            return { met, needs, proof: parts.length ? `${parts.join('; ')}.` : 'No AMC and no AMC quote.' };
        },
    },
    PERIODIC_AC_SERVICE_RENEWAL: {
        title: 'Periodic AC service due',
        check: (f, now) => {
            const needs = 'AC customer with a completed job, last service 90 days ago or more.';
            if (!('completed_job_count' in f)) return unknown(needs);
            const d = daysSinceLastService(f, now);
            const jobs = num(f.completed_job_count) ?? 0;
            const met = isAcCustomer(f) && jobs > 0 && d !== null && d >= 90;
            return { met, needs, proof: `${isAcCustomer(f) ? 'AC customer' : 'Not an AC customer'}, ${jobs} completed job(s), last service ${d === null ? 'date unknown' : `${d} days ago`}.` };
        },
    },
    ANNUAL_MAINTENANCE_RENEWAL: {
        title: 'Yearly maintenance due',
        check: (f, now) => {
            const needs = 'A completed job, last service 335 to 364 days ago (about 12 months).';
            if (!('completed_job_count' in f)) return unknown(needs);
            const d = daysSinceLastService(f, now);
            const jobs = num(f.completed_job_count) ?? 0;
            const met = jobs > 0 && d !== null && d >= 335 && d < 365;
            return { met, needs, proof: `${jobs} completed job(s), last service ${d === null ? 'date unknown' : `${d} days ago`}.` };
        },
    },
    SEASONAL_AC_MAINTENANCE: {
        title: 'Seasonal AC maintenance',
        check: (f, now) => {
            const needs = 'AC customer with a completed job, in April to September, last service at least 90 days ago.';
            if (!('completed_job_count' in f)) return unknown(needs);
            const d = daysSinceLastService(f, now);
            const jobs = num(f.completed_job_count) ?? 0;
            const month = now.getMonth() + 1;
            const met = isAcCustomer(f) && jobs > 0 && month >= 4 && month <= 9 && d !== null && d >= 90;
            return {
                met, needs,
                proof: `${isAcCustomer(f) ? 'AC customer' : 'Not an AC customer'}, ${jobs} job(s), last service ${d === null ? 'date unknown' : `${d} days ago`}, ${month >= 4 && month <= 9 ? 'inside' : 'outside'} the April to September season.`,
            };
        },
    },
    WINBACK_DORMANT_180_PLUS: {
        title: 'Win back a dormant customer',
        check: (f, now) => {
            const needs = 'A completed job, last service at least 180 days ago.';
            if (!('completed_job_count' in f)) return unknown(needs);
            const d = daysSinceLastService(f, now);
            const jobs = num(f.completed_job_count) ?? 0;
            const met = jobs > 0 && d !== null && d >= 180;
            return { met, needs, proof: `${jobs} completed job(s), last service on ${dateText(f.last_service_date ?? f.latest_job_completed_date)}${d !== null ? ` (${d} days ago)` : ''}.` };
        },
    },
    ACQ_UNCONVERTED_INQUIRY: {
        title: 'Quote that never became a job',
        check: (f) => {
            const needs = 'No completed jobs, and a quote on file.';
            if (!('completed_job_count' in f)) return unknown(needs);
            const jobs = num(f.completed_job_count) ?? 0;
            const met = jobs === 0 && has(f.latest_quote_id);
            return {
                met, needs,
                proof: has(f.latest_quote_id)
                    ? `${jobs} completed jobs. Quote ${f.latest_quote_ref ?? ''} (#${f.latest_quote_id}) for ${aed(f.latest_quote_total)}${has(f.latest_quote_status_text) ? `, status: ${f.latest_quote_status_text}` : ''}.`
                    : `${jobs} completed jobs and no quote on file.`,
            };
        },
    },
};

/** A readable sentence for a signal object from the decision log, e.g. a stale open job. */
export function describeSignal(s: any): string {
    if (typeof s === 'string') return s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
    if (!s || typeof s !== 'object') return String(s ?? '');
    const type = String(s.signal_type || s.type || s.name || '');
    if (type === 'stale_active_job_warning') {
        const age = num(s.age_days);
        return `Open job (eWorks ID #${s.jobId ?? s.job_id ?? '?'}) is ${age !== null ? `${age.toLocaleString('en-US')} days old` : 'very old'}. It is stale, so it is ignored for the active-job check (it only counts when under 90 days old).`;
    }
    const rest = Object.entries(s).filter(([k]) => !['signal_type', 'type', 'name'].includes(k)).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
    const head = type ? type.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Signal';
    return rest.length ? `${head} (${rest.join(', ')})` : head;
}
