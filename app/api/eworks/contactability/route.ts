import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/fetch-all';

export const dynamic = 'force-dynamic';

/**
 * Every eWorks customer with what is needed to see who can be messaged. No date filter on purpose.
 * Login is enforced by proxy.ts.
 */
export async function GET() {
    const { data, error } = await fetchAllRows(() =>
        supabaseAdmin
            .from('customers')
            .select('id, eworks_customer_id, full_name, customer_name, city, email, phone_e164, mobile_raw, telephone_raw, total_job_count, total_invoiced_value, is_reachable, has_email, has_phone, eworks_jobs_synced_at, eworks_invoices_synced_at')
            .not('eworks_customer_id', 'is', null)
            .order('total_invoiced_value', { ascending: false, nullsFirst: false })
    );
    if (error) {
        console.error('[eworks/contactability]', error);
        return NextResponse.json({ ok: false, message: 'Could not load customers from the database.' }, { status: 502 });
    }
    return NextResponse.json({ ok: true, customers: data }, { headers: { 'Cache-Control': 'no-store' } });
}
