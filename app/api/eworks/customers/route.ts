import { buildPeriod, JobBasis } from '@/lib/eworks-period';
import { fetchAllRows } from '@/lib/fetch-all';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getCachedData, setCachedData } from '@/lib/cache-utils';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
        const limit = Math.max(1, parseInt(searchParams.get('limit') || '5', 10));
        const search = (searchParams.get('search') || '').trim().toLowerCase();
        const category = searchParams.get('category') || 'all';
        const contact = searchParams.get('contact') || 'all';

        // Calendar days (yyyy-MM-dd) as picked on screen.
        const dayParam = (name: string) => (/^\d{4}-\d{2}-\d{2}$/.test(searchParams.get(name) || '') ? searchParams.get(name)! : null);
        const fromDay = dayParam('from_date');
        const toDay = dayParam('to_date') || fromDay;
        const basis: JobBasis = searchParams.get('job_date') === 'created' ? 'created' : 'completed';

        const cacheKey = `eworks-api:${page}:${limit}:${search}:${category}:${contact}:${fromDay || 'none'}:${toDay || 'none'}:${basis}`;
        const cached = getCachedData<any>(cacheKey);
        if (cached) {
            return NextResponse.json(cached, {
                headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' }
            });
        }

        // 1. Fetch all customer records from Supabase public.customers table
        const { data: allCustomers, error } = await fetchAllRows(() => supabaseAdmin.from('customers').select('*').not('eworks_customer_id', 'is', null));

        // Never fall back to built-in sample customers: staff could act on made-up people.
        if (error) {
            console.error('Error fetching eWorks customers from Supabase:', error);
            return NextResponse.json(
                { error: 'Could not load customers from the database. Please try again.' },
                { status: 502 }
            );
        }

        // Newest first. Sorted here: sorting these wide rows in the database hit its statement timeout.
        let customers = ((allCustomers || []) as any[]).sort((a, b) => String(b.eworks_last_updated_on || '').localeCompare(String(a.eworks_last_updated_on || '')));

        // With a date range, everything comes from the job, quote and invoice rows inside it.
        let period: ReturnType<typeof buildPeriod> | null = null;
        let sync: { jobs: number; quotes: number; invoices: number; total: number } | null = null;
        if (fromDay && toDay) {
            const inRange = (table: string, column: string) =>
                fetchAllRows(() => {
                    const q = supabaseAdmin.from(table).select('*');
                    // created_on is a timestamp, so take the whole of the last day.
                    return column === 'created_on'
                        ? q.gte(column, `${fromDay}T00:00:00Z`).lte(column, `${toDay}T23:59:59.999Z`)
                        : q.gte(column, fromDay).lte(column, toDay);
                }, 'eworks_id');
            const accounts = async (table: string) => {
                const { data, error: e } = await fetchAllRows(() => supabaseAdmin.from(table).select('eworks_id, eworks_customer_id'), 'eworks_id');
                if (e) throw e;
                return new Set((data || []).map((r: any) => r.eworks_customer_id)).size;
            };
            const [j, q, inv, jobAccounts, quoteAccounts, invoiceAccounts] = await Promise.all([
                inRange('eworks_jobs', basis === 'created' ? 'created_on' : 'job_completed_date'),
                inRange('eworks_quotes', 'quote_date'),
                inRange('eworks_invoices', 'invoice_date'),
                accounts('eworks_jobs'),
                accounts('eworks_quotes'),
                accounts('eworks_invoices'),
            ]);
            const readError = j.error || q.error || inv.error;
            if (readError) throw readError;
            sync = { jobs: jobAccounts, quotes: quoteAccounts, invoices: invoiceAccounts, total: customers.length };
            period = buildPeriod(customers, j.data || [], q.data || [], inv.data || [], new Date().toISOString().slice(0, 10));
            customers = period.customers;
        }

        // 2. Compute Global Real Metrics from live database rows
        let totalInvoiced = 0;
        let totalReceived = 0;
        let totalOutstanding = 0;
        let activeJobs = 0;
        let completedJobs = 0;
        let totalJobs = 0;
        let pendingQuotes = 0;
        let totalQuotes = 0;
        let amcCustomers = 0;
        let retentionReady = 0;
        let unpaidInvoices = 0;
        let overdueInvoices = 0;

        // Service Category breakdown counters
        const serviceCategoryMap: Record<string, { count: number; revenue: number }> = {};

        // Highlight insight counters
        let highestUnpaidCustomer = { name: 'N/A', id: 'N/A', amount: 0 };
        let largestInvoiceCustomer = { name: 'N/A', id: 'N/A', amount: 0 };
        let highestJobVolumeCustomer = { name: 'N/A', id: 'N/A', count: 0 };
        let oldestJobRecord = { name: 'N/A', date: 'N/A', title: 'N/A' };

        let maxUnpaid = -1;
        let maxInvoiced = -1;
        let maxJobs = -1;
        let earliestDate: Date | null = null;

        customers.forEach(c => {
            totalInvoiced += Number(c.total_invoiced_value || 0);
            totalReceived += Number(c.total_received_value || 0);
            totalOutstanding += Number(c.total_outstanding_balance || 0);
            activeJobs += Number(c.active_job_count || 0);
            completedJobs += Number(c.completed_job_count || 0);
            totalJobs += Number(c.total_job_count || 0);
            pendingQuotes += Number(c.pending_quote_count || 0);
            totalQuotes += Number(c.total_quote_count || 0);

            if (c.has_amc) amcCustomers++;
            if (c.decision_status === 'READY') retentionReady++;
            if (c.has_unpaid_invoice || c.has_overdue_invoice) unpaidInvoices++;
            if (c.has_overdue_invoice) overdueInvoices++;

            const cat = c.latest_quoted_service_category || 'General Service';
            if (!serviceCategoryMap[cat]) {
                serviceCategoryMap[cat] = { count: 0, revenue: 0 };
            }
            serviceCategoryMap[cat].count += Number(c.total_job_count || 1);
            serviceCategoryMap[cat].revenue += Number(c.total_invoiced_value || 0);

            const name = c.full_name || c.customer_name || `Customer #${c.eworks_customer_id || c.id}`;
            const custId = c.eworks_customer_id ? `ID #${c.eworks_customer_id}` : `ID #${c.id}`;

            // Highest Unpaid Balance
            const unpaid = Number(c.total_outstanding_balance || 0);
            if (unpaid > maxUnpaid) {
                maxUnpaid = unpaid;
                highestUnpaidCustomer = { name, id: custId, amount: unpaid };
            }

            // Largest Invoiced Value
            const invoiced = Number(c.total_invoiced_value || 0);
            if (invoiced > maxInvoiced) {
                maxInvoiced = invoiced;
                largestInvoiceCustomer = { name, id: custId, amount: invoiced };
            }

            // Highest Job Volume
            const jobCount = Number(c.total_job_count || 0);
            if (jobCount > maxJobs) {
                maxJobs = jobCount;
                highestJobVolumeCustomer = { name, id: custId, count: jobCount };
            }

            // Oldest Job Created / Record
            const jobDateRaw = c.latest_job_start_date || c.eworks_created_on || c.created_at;
            if (jobDateRaw) {
                const d = new Date(jobDateRaw);
                if (!isNaN(d.getTime())) {
                    if (!earliestDate || d.getTime() < earliestDate.getTime()) {
                        earliestDate = d;
                        oldestJobRecord = {
                            name,
                            date: d.toISOString(),
                            title: c.latest_quoted_service_category || 'Service Job'
                        };
                    }
                }
            }
        });

        // Format service categories array for pie charts
        const categoryColors: Record<string, string> = {
            'AC Service': '#3b82f6',
            'Cleaning': '#06b6d4',
            'Plumbing': '#0284c7',
            'Electrical': '#8b5cf6',
            'Carpentry': '#f59e0b',
            'General Service': '#10b981'
        };

        const serviceCategories = Object.entries(serviceCategoryMap)
            .map(([name, stat]) => ({
                name,
                count: stat.count,
                revenue: stat.revenue,
                color: categoryColors[name] || '#6366f1'
            }))
            .sort((a, b) => b.count - a.count);

        // 3. Compute Real Filter Counts across categories
        // In a date range, the job, quote and invoice filters look at that period only.
        const hasActive = (c: any) => Number((c.period ? c.period.activeJobs : c.active_job_count) || 0) > 0;
        const hasPending = (c: any) => (c.period ? c.period.pendingQuotes > 0 : Boolean(c.has_pending_quote));
        const hasUnpaid = (c: any) => (c.period ? c.period.unpaidInvoices > 0 : Boolean(c.has_unpaid_invoice) || Boolean(c.has_overdue_invoice));

        const filterCounts = {
            all: customers.length,
            active_jobs: customers.filter(hasActive).length,
            pending_quotes: customers.filter(hasPending).length,
            unpaid_invoices: customers.filter(hasUnpaid).length,
            amc: customers.filter(c => Boolean(c.has_amc)).length,
            retention_ready: customers.filter(c => c.decision_status === 'READY').length
        };

        // 4. Apply Filters (search & category)
        const filteredCustomers = customers.filter(c => {
            if (contact === 'contactable' && c.is_reachable !== true) return false;
            if (contact === 'not' && c.is_reachable !== false) return false;

            // Search filter
            if (search) {
                const fullName = String(c.full_name || '').toLowerCase();
                const custName = String(c.customer_name || '').toLowerCase();
                const email = String(c.email || '').toLowerCase();
                const phone = String(c.phone_e164 || c.mobile_raw || '').toLowerCase();
                const eworksId = String(c.eworks_customer_id || '').toLowerCase();
                const quoteRef = String(c.latest_quote_ref || '').toLowerCase();
                const invoiceRef = String(c.latest_invoice_ref || '').toLowerCase();

                const matchesSearch =
                    fullName.includes(search) ||
                    custName.includes(search) ||
                    email.includes(search) ||
                    phone.includes(search) ||
                    eworksId.includes(search) ||
                    quoteRef.includes(search) ||
                    invoiceRef.includes(search);

                if (!matchesSearch) return false;
            }

            // Category filter
            if (category === 'active_jobs') return hasActive(c);
            if (category === 'pending_quotes') return hasPending(c);
            if (category === 'unpaid_invoices') return hasUnpaid(c);
            if (category === 'amc') return Boolean(c.has_amc);
            if (category === 'retention_ready') return c.decision_status === 'READY';

            return true;
        });

        // 5. Paginate filtered customers
        const startIndex = (page - 1) * limit;
        const paginatedCustomers = filteredCustomers.slice(startIndex, startIndex + limit);

        // Normalize JSON fields like active_jobs / service_history for response
        const processedCustomers = paginatedCustomers.map(c => {
            let activeJobsArr = [];
            if (c.active_jobs) {
                if (typeof c.active_jobs === 'string') {
                    try {
                        activeJobsArr = JSON.parse(c.active_jobs);
                    } catch {
                        activeJobsArr = [];
                    }
                } else if (Array.isArray(c.active_jobs)) {
                    activeJobsArr = c.active_jobs;
                }
            }

            let serviceHistArr = null;
            if (c.service_history) {
                if (typeof c.service_history === 'string') {
                    try {
                        serviceHistArr = JSON.parse(c.service_history);
                    } catch {
                        serviceHistArr = null;
                    }
                } else if (Array.isArray(c.service_history)) {
                    serviceHistArr = c.service_history;
                }
            }

            return {
                ...c,
                active_jobs: activeJobsArr,
                service_history: serviceHistArr
            };
        });

        const responsePayload = {
            customers: processedCustomers,
            pagination: {
                total: filteredCustomers.length,
                page,
                limit,
                totalPages: Math.max(1, Math.ceil(filteredCustomers.length / limit))
            },
            metrics: period ? period.metrics : {
                totalCustomers: customers.length,
                totalInvoiced,
                totalReceived,
                totalOutstanding,
                activeJobs,
                completedJobs,
                totalJobs,
                pendingQuotes,
                totalQuotes,
                amcCustomers,
                retentionReady,
                unpaidInvoices,
                overdueInvoices,
                serviceCategories,
                highlights: {
                    highestUnpaidCustomer,
                    largestInvoiceCustomer,
                    highestJobVolumeCustomer,
                    oldestJobRecord
                }
            },
            sync,
            filterCounts
        };

        setCachedData(cacheKey, responsePayload);

        return NextResponse.json(responsePayload, {
            headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' }
        });

    } catch (err: any) {
        console.error('Unhandled error in eWorks customers API:', err);
        return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
    }
}
