import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/fetch-all';

export const dynamic = 'force-dynamic';

/**
 * The people behind the dashboard's Total Leads number: same date rule (created_at, else
 * eworks_created_on) as /api/metrics/master. Without from/to, everyone. Login is enforced by proxy.ts.
 */
export async function GET(request: NextRequest) {
    const params = new URL(request.url).searchParams;
    const parse = (v: string | null) => (v && !isNaN(new Date(v).getTime()) ? new Date(v) : null);
    const from = parse(params.get('from'));
    const to = parse(params.get('to'));

    const { data, error } = await fetchAllRows(() =>
        supabaseAdmin
            .from('customers')
            .select('id, eworks_customer_id, full_name, customer_name, city, email, phone_e164, mobile_raw, telephone_raw, created_at, eworks_created_on, is_reachable, has_email, has_phone')
            .order('created_at', { ascending: false })
    );
    if (error) {
        console.error('[metrics/leads]', error);
        return NextResponse.json({ ok: false, message: 'Could not load the leads.' }, { status: 502 });
    }

    const leads = (data || []).filter((c) => {
        if (!from && !to) return true;
        const dt = c.created_at || c.eworks_created_on;
        if (!dt) return false;
        const d = new Date(dt);
        return (!from || d >= from) && (!to || d <= to);
    });
    return NextResponse.json({ ok: true, leads }, { headers: { 'Cache-Control': 'no-store' } });
}
