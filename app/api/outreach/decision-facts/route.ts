import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { DECISION_FACT_COLUMNS } from '@/lib/decision-rules';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The customer columns the decision rules look at, so the Outreach Leads screen can show real proof
 * ("AMC expires 14 Jan, job #123") next to each rule. Login is enforced by proxy.ts; only the
 * columns listed in DECISION_FACT_COLUMNS are returned.
 */
export async function GET(request: NextRequest) {
    const id = new URL(request.url).searchParams.get('customer_id') || '';
    if (!UUID_RE.test(id)) {
        return NextResponse.json({ ok: false, message: 'customer_id must be a customer uuid.' }, { status: 400 });
    }
    const { data, error } = await supabaseAdmin.from('customers').select('*').eq('id', id).maybeSingle();
    if (error) {
        console.error('[decision-facts]', error);
        return NextResponse.json({ ok: false, message: 'Could not read the customer.' }, { status: 502 });
    }
    if (!data) return NextResponse.json({ ok: false, message: 'Customer not found.' }, { status: 404 });

    const facts: Record<string, any> = {};
    for (const c of DECISION_FACT_COLUMNS) if (c in (data as any)) facts[c] = (data as any)[c];
    return NextResponse.json({ ok: true, facts }, { headers: { 'Cache-Control': 'no-store' } });
}
