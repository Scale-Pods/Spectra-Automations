/**
 * eWorks numbers for a chosen date range, computed from the job, quote and invoice rows themselves
 * (not the lifetime totals on public.customers), following the eWorks Job and Quote Summary reports.
 */
export type JobBasis = 'completed' | 'created';

export const JOB_STATUS: Record<number, string> = { 1: 'Unassigned', 2: 'Appointed', 3: 'In Progress', 4: 'Action Required', 5: 'Completed', 10: 'Authorised', 11: 'Invoiced', 6: 'Cancelled', 15: 'Accepted' };
export const QUOTE_STATUS: Record<number, string> = { 1: 'Draft', 2: 'Processed', 3: 'Call Back', 4: 'Accepted', 5: 'Rejected', 9: 'Converted' };
const ACTIVE = [1, 2, 3, 4];
const DONE = [5, 10, 11];
const PENDING_QUOTE = [1, 2, 3];
/** Draft and Credited / Cancelled invoices are not revenue. */
const SKIPPED_INVOICE = [1, 6];
const UNPAID = [2, 3];

const n = (v: any) => Number(v || 0);
const money = (v: number) => Math.round(v * 100) / 100;
const sum = (rows: any[], key: string) => money(rows.reduce((a, r) => a + n(r[key]), 0));
const day = (v: any) => String(v || '').slice(0, 10);

function byStatus(rows: any[], names: Record<number, string>) {
    const out = new Map<string, number>();
    rows.forEach((r) => {
        const label = names[n(r.status)] || r.status_text || `Status ${r.status}`;
        out.set(label, (out.get(label) || 0) + 1);
    });
    return Array.from(out, ([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

const isPendingQuote = (q: any, today: string) =>
    PENDING_QUOTE.includes(n(q.status)) && !q.converted_date && (!q.expiry_date || day(q.expiry_date) >= today);
const isUnpaid = (i: any) => UNPAID.includes(n(i.status)) && n(i.balance_amount) > 0;
const isOverdue = (i: any, today: string) => isUnpaid(i) && !!i.due_date && day(i.due_date) < today;

const PIE: Record<string, string> = { AC: '#3b82f6', Cleaning: '#06b6d4', Plumbing: '#0284c7', Electrical: '#8b5cf6', Carpentry: '#f59e0b', General: '#10b981' };

/** `jobs`, `quotes` and `invoices` are already limited to the range. */
export function buildPeriod(customers: any[], jobs: any[], quotes: any[], allInvoices: any[], today: string) {
    const invoices = allInvoices.filter((i) => !SKIPPED_INVOICE.includes(n(i.status)));

    const rows = new Map<number, { jobs: any[]; quotes: any[]; invoices: any[] }>();
    const add = (kind: 'jobs' | 'quotes' | 'invoices', list: any[]) =>
        list.forEach((r) => {
            const id = n(r.eworks_customer_id);
            if (!rows.has(id)) rows.set(id, { jobs: [], quotes: [], invoices: [] });
            rows.get(id)![kind].push(r);
        });
    add('jobs', jobs);
    add('quotes', quotes);
    add('invoices', invoices);

    // Each customer with something in the range, carrying this period's own counts.
    const periodCustomers = customers
        .filter((c) => rows.has(n(c.eworks_customer_id)))
        .map((c) => {
            const r = rows.get(n(c.eworks_customer_id))!;
            const latestQuote = [...r.quotes].sort((a, b) => day(b.quote_date).localeCompare(day(a.quote_date)))[0];
            return {
                ...c,
                period: {
                    jobs: r.jobs.length,
                    activeJobs: r.jobs.filter((j) => ACTIVE.includes(n(j.status))).length,
                    completedJobs: r.jobs.filter((j) => DONE.includes(n(j.status))).length,
                    quotes: r.quotes.length,
                    pendingQuotes: r.quotes.filter((q) => isPendingQuote(q, today)).length,
                    latestQuoteRef: latestQuote?.quote_ref || null,
                    quoteValue: sum(r.quotes, 'quote_sub_total'),
                    invoices: r.invoices.length,
                    invoiced: sum(r.invoices, 'invoice_total'),
                    outstanding: sum(r.invoices.filter(isUnpaid), 'balance_amount'),
                    unpaidInvoices: r.invoices.filter(isUnpaid).length,
                },
            };
        });

    const byId = new Map(customers.map((c) => [n(c.eworks_customer_id), c]));
    const who = (id: number) => {
        const c = byId.get(id);
        return { name: c?.full_name || c?.customer_name || `Customer #${id}`, id: `ID #${id}` };
    };
    const top = (value: (r: { jobs: any[]; invoices: any[] }) => number) => {
        let best: { id: number; v: number } | null = null;
        rows.forEach((r, id) => {
            const v = value(r);
            if (v > 0 && (!best || v > (best as any).v)) best = { id, v };
        });
        return best as { id: number; v: number } | null;
    };
    const unpaidTop = top((r) => sum(r.invoices.filter(isUnpaid), 'balance_amount'));
    const invoicedTop = top((r) => sum(r.invoices, 'invoice_total'));
    const jobsTop = top((r) => r.jobs.filter((j) => n(j.status) !== 6).length);

    const oldest = [...jobs.map((r) => ({ r, what: r.job_ref || 'Job' })), ...quotes.map((r) => ({ r, what: r.quote_ref || 'Quote' })), ...invoices.map((r) => ({ r, what: r.invoice_ref || 'Invoice' }))]
        .filter((x) => x.r.created_on)
        .sort((a, b) => String(a.r.created_on).localeCompare(String(b.r.created_on)))[0];

    const categories = new Map<string, { count: number; revenue: number }>();
    jobs.filter((j) => n(j.status) !== 6).forEach((j) => {
        const name = j.service_category || 'General';
        const cur = categories.get(name) || { count: 0, revenue: 0 };
        categories.set(name, { count: cur.count + 1, revenue: money(cur.revenue + n(j.job_sub_total)) });
    });

    const pendingQuotes = quotes.filter((q) => isPendingQuote(q, today));
    const unpaid = invoices.filter(isUnpaid);
    const overdue = invoices.filter((i) => isOverdue(i, today));

    const metrics = {
        totalCustomers: periodCustomers.length,
        totalInvoiced: sum(invoices, 'invoice_total'),
        totalReceived: sum(invoices, 'received_amount'),
        totalOutstanding: sum(unpaid, 'balance_amount'),
        activeJobs: jobs.filter((j) => ACTIVE.includes(n(j.status))).length,
        completedJobs: jobs.filter((j) => DONE.includes(n(j.status))).length,
        totalJobs: jobs.length,
        pendingQuotes: pendingQuotes.length,
        totalQuotes: quotes.length,
        amcCustomers: new Set(quotes.filter((q) => q.is_amc).map((q) => q.eworks_customer_id)).size,
        retentionReady: periodCustomers.filter((c) => c.decision_status === 'READY').length,
        unpaidInvoices: unpaid.length,
        overdueInvoices: overdue.length,
        serviceCategories: Array.from(categories, ([name, v]) => ({ name, ...v, color: PIE[name] || '#6366f1' })).sort((a, b) => b.count - a.count),
        highlights: {
            highestUnpaidCustomer: unpaidTop ? { ...who(unpaidTop.id), amount: unpaidTop.v } : { name: 'N/A', id: 'N/A', amount: 0 },
            largestInvoiceCustomer: invoicedTop ? { ...who(invoicedTop.id), amount: invoicedTop.v } : { name: 'N/A', id: 'N/A', amount: 0 },
            highestJobVolumeCustomer: jobsTop ? { ...who(jobsTop.id), count: jobsTop.v } : { name: 'N/A', id: 'N/A', count: 0 },
            oldestJobRecord: oldest ? { name: who(n(oldest.r.eworks_customer_id)).name, date: oldest.r.created_on, title: oldest.what } : { name: 'N/A', date: null, title: 'N/A' },
        },
        breakdown: {
            jobs: { byStatus: byStatus(jobs, JOB_STATUS), excVat: sum(jobs, 'job_sub_total'), incVat: sum(jobs, 'job_total') },
            quotes: { byStatus: byStatus(quotes, QUOTE_STATUS), excVat: sum(quotes, 'quote_sub_total'), incVat: sum(quotes, 'quote_total') },
            invoices: { count: invoices.length, overdueAmount: sum(overdue, 'balance_amount') },
        },
    };
    return { customers: periodCustomers, metrics };
}
