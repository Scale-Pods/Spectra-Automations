import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/fetch-all';
import { MESSAGE_LITE_COLUMNS, MessageLite, isReply, replyStats } from '@/lib/reply-stats';
import { subDays, startOfDay, endOfDay } from 'date-fns';
import { getCachedData, setCachedData } from '@/lib/cache-utils';

export const dynamic = 'force-dynamic';

export interface MasterMetrics {
    totalLeads: number;
    allTimeTotalLeads?: number;
    oldestLeadDate: string | null;
    totalWaReachouts: number;
    totalWaReplies: number;
    totalVoiceCalls: number;
    ownerVoiceCalls: number;
    normalVapiCost: number;
    ownerVapiCost: number;
    leadsDaily: { date: string; leads: number }[];
    dailyAcquisition?: { date: string; leads: number }[];
    ownerWaReachouts: number;
    ownerWaReplies: number;
    activityEmailCount?: number;
    activityEmailSentCount?: number;
    activityEmailUniqueLeadsCount?: number;
    activityEmailLeadRepliesCount?: number;
    activityEmailReplyRate?: string;
    totalWaUniqueLeadsCount?: number;
    totalWaLeadReplies?: number;
    totalUniqueLeadsContacted?: number;
    totalLeadReplies?: number;
    overallReplyRate?: string;
    activityWaCount?: number;
    activityVoiceCount?: number;
    activitySmsCount?: number;
    activityRepliesCount?: number;
    activityTotalCount?: number;
    eworksInvoiced?: number;
    eworksActiveJobs?: number;
    eworksPendingQuotes?: number;
    eworksCustomers?: number;
    eworksOutstanding?: number;
    eworksCompletedJobs?: number;
    eworksOverdueInvoices?: number;
    emailContactedReplied?: number;
    contactedReplied?: number;
    leadContact?: { contactable: number; notContactable: number; missingPhone: number; missingEmail: number };
}

const CUSTOMER_COLUMNS = 'id, created_at, eworks_created_on, eworks_customer_id, is_reachable, has_phone, has_email, total_invoiced_value, total_outstanding_balance, active_job_count, completed_job_count, pending_quote_count, overdue_invoice_count';

const HEADERS = { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' };

export async function GET(request: NextRequest): Promise<NextResponse> {
    try {
        const { searchParams } = new URL(request.url);
        const fromParam = searchParams.get('from') || searchParams.get('start_date');
        const toParam = searchParams.get('to') || searchParams.get('end_date');

        const now = new Date();
        const fromDate = fromParam ? new Date(fromParam) : subDays(startOfDay(now), 7);
        const toDate = toParam ? new Date(toParam) : endOfDay(now);
        const from = fromDate.toISOString();
        const to = toDate.toISOString();

        const cacheKey = `master-metrics:${from}:${to}`;
        const cached = getCachedData<MasterMetrics>(cacheKey);
        if (cached) return NextResponse.json(cached, { headers: HEADERS });

        const [customerRead, messageRead] = await Promise.all([
            fetchAllRows(() => supabaseAdmin.from('customers').select(CUSTOMER_COLUMNS)),
            fetchAllRows<MessageLite & { sent_or_received_at?: string; created_at?: string }>(() =>
                supabaseAdmin
                    .from('messages')
                    .select(MESSAGE_LITE_COLUMNS)
                    .or(`and(sent_or_received_at.gte.${from},sent_or_received_at.lte.${to}),and(sent_or_received_at.is.null,created_at.gte.${from},created_at.lte.${to})`)
            ),
        ]);
        if (customerRead.error || messageRead.error) throw customerRead.error || messageRead.error;
        const customers = customerRead.data || [];
        const messages = messageRead.data || [];

        // Leads that arrived in the selected range, split by whether they can be messaged.
        let oldestLeadDate: string | null = null;
        const leadContact = { contactable: 0, notContactable: 0, missingPhone: 0, missingEmail: 0 };
        let totalLeads = 0;
        // eWorks totals cover every eWorks customer, whatever the date range.
        const eworks = { customers: 0, invoiced: 0, outstanding: 0, active: 0, completed: 0, quotes: 0, overdue: 0 };

        for (const c of customers) {
            const dt = c.created_at || c.eworks_created_on;
            const d = dt ? new Date(dt) : null;
            if (d && !isNaN(d.getTime())) {
                if (!oldestLeadDate || d < new Date(oldestLeadDate)) oldestLeadDate = dt;
                if (d >= fromDate && d <= toDate) {
                    totalLeads++;
                    if (c.is_reachable === false) leadContact.notContactable++;
                    else leadContact.contactable++;
                    if (c.has_phone === false) leadContact.missingPhone++;
                    if (c.has_email === false) leadContact.missingEmail++;
                }
            }
            if (c.eworks_customer_id != null) {
                eworks.customers++;
                eworks.invoiced += Number(c.total_invoiced_value || 0);
                eworks.outstanding += Number(c.total_outstanding_balance || 0);
                eworks.active += Number(c.active_job_count || 0);
                eworks.completed += Number(c.completed_job_count || 0);
                eworks.quotes += Number(c.pending_quote_count || 0);
                eworks.overdue += Number(c.overdue_invoice_count || 0);
            }
        }

        const dailyMap = new Map<string, number>();
        for (const d = new Date(fromDate); d <= toDate; d.setDate(d.getDate() + 1)) dailyMap.set(d.toISOString().split('T')[0], 0);
        messages.forEach((m) => {
            const key = new Date((m.sent_or_received_at || m.created_at)!).toISOString().split('T')[0];
            dailyMap.set(key, (dailyMap.get(key) || 0) + 1);
        });
        const dailyAcquisition = Array.from(dailyMap, ([date, leads]) => ({ date, leads })).sort((a, b) => a.date.localeCompare(b.date));

        const onChannel = (name: string) => messages.filter((m) => String(m.channel || '').toUpperCase() === name);
        const email = onChannel('EMAIL');
        const wa = onChannel('WHATSAPP');
        const emailStats = replyStats(email);
        const waStats = replyStats(wa);
        const all = replyStats(messages);
        const emailSent = email.filter((m) => String(m.direction || '').toUpperCase() === 'OUTBOUND').length;
        const waSent = wa.filter((m) => !isReply(m)).length;
        const voice = onChannel('VOICE').length;
        const sms = onChannel('SMS').length;

        const metrics: MasterMetrics = {
            totalLeads,
            allTimeTotalLeads: customers.length,
            oldestLeadDate,
            leadContact,
            totalWaReachouts: waSent,
            totalWaReplies: waStats.replied,
            totalVoiceCalls: voice,
            ownerVoiceCalls: 0,
            normalVapiCost: 0,
            ownerVapiCost: 0,
            leadsDaily: dailyAcquisition,
            dailyAcquisition,
            ownerWaReachouts: 0,
            ownerWaReplies: 0,
            activityEmailCount: emailSent,
            activityEmailSentCount: emailSent,
            activityEmailUniqueLeadsCount: emailStats.contacted,
            activityEmailLeadRepliesCount: emailStats.contactedWhoReplied,
            activityEmailReplyRate: emailStats.rate,
            emailContactedReplied: emailStats.contactedWhoReplied,
            totalWaUniqueLeadsCount: waStats.contacted,
            totalWaLeadReplies: waStats.replied,
            totalUniqueLeadsContacted: all.contacted,
            totalLeadReplies: all.replied,
            contactedReplied: all.contactedWhoReplied,
            overallReplyRate: all.rate,
            activityWaCount: wa.length,
            activityVoiceCount: voice,
            activitySmsCount: sms,
            activityRepliesCount: all.replied,
            activityTotalCount: emailSent + waSent + voice + sms,
            eworksCustomers: eworks.customers,
            eworksInvoiced: eworks.invoiced,
            eworksOutstanding: eworks.outstanding,
            eworksActiveJobs: eworks.active,
            eworksCompletedJobs: eworks.completed,
            eworksPendingQuotes: eworks.quotes,
            eworksOverdueInvoices: eworks.overdue,
        };

        setCachedData(cacheKey, metrics);
        return NextResponse.json(metrics, { headers: HEADERS });
    } catch (error) {
        console.error('Error in master metrics route:', error);
        return NextResponse.json({ error: 'Could not load the dashboard numbers.' }, { status: 502 });
    }
}
