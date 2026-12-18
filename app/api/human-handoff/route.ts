import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { jwtVerify } from 'jose';
import { supabaseAdmin } from '@/lib/supabase';
import { HANDOFF_COLUMNS, toHandoffState, NO_HANDOFF } from '@/lib/human-handoff';

export const dynamic = 'force-dynamic';

const JWT_SECRET = process.env.JWT_SECRET || 'your-fallback-secret-change-this';
const secret = new TextEncoder().encode(JWT_SECRET);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = {
    'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    Expires: '0',
};

async function getStaff(): Promise<string | null> {
    try {
        const token = (await cookies()).get('auth_token')?.value;
        if (!token) return null;
        const { payload } = await jwtVerify(token, secret);
        return String(payload.email || payload.userId || '') || null;
    } catch {
        return null;
    }
}

/** Resolve one customer row by id, phone or email (same fields the Gate matches on). */
async function findCustomer(params: { customerId?: string | null; phone?: string | null; email?: string | null }) {
    const cols = `id, ${HANDOFF_COLUMNS}`;
    const { customerId, phone, email } = params;

    if (customerId && UUID_RE.test(customerId)) {
        const { data, error } = await supabaseAdmin.from('customers').select(cols).eq('id', customerId).maybeSingle();
        if (error) throw error;
        if (data) return data as any;
    }

    // customer id slot may actually carry a phone number (leads without a customer row)
    const phoneRaw = phone || (customerId && !UUID_RE.test(customerId) ? customerId : null);
    const digits = String(phoneRaw || '').replace(/\D/g, '');
    if (digits.length >= 7) {
        const { data, error } = await supabaseAdmin
            .from('customers')
            .select(cols)
            .in('phone_e164', [`+${digits}`, digits])
            .limit(1);
        if (error) throw error;
        if (data && data[0]) return data[0] as any;
    }

    if (email && email.includes('@')) {
        const { data, error } = await supabaseAdmin
            .from('customers')
            .select(cols)
            .ilike('email', email.trim())
            .limit(1);
        if (error) throw error;
        if (data && data[0]) return data[0] as any;
    }
    return null;
}

export async function GET(request: NextRequest) {
    try {
        // Handoff state includes staff identity + notes, so it is staff-only.
        if (!(await getStaff())) {
            return NextResponse.json({ success: false, error: 'Not authenticated.' }, { status: 401 });
        }
        const { searchParams } = new URL(request.url);
        const row = await findCustomer({
            customerId: searchParams.get('customer_id'),
            phone: searchParams.get('phone'),
            email: searchParams.get('email'),
        });
        if (!row) {
            return NextResponse.json(
                { success: true, customer_id: null, handoff: NO_HANDOFF },
                { headers: NO_STORE }
            );
        }
        return NextResponse.json(
            { success: true, customer_id: row.id, handoff: toHandoffState(row) },
            { headers: NO_STORE }
        );
    } catch (err: any) {
        console.error('[API /api/human-handoff] GET error:', err);
        return NextResponse.json({ success: false, error: err.message || 'Internal Server Error' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const staff = await getStaff();
        if (!staff) {
            return NextResponse.json({ success: false, error: 'Not authenticated.' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const { customer_id, action } = body as { customer_id?: string; action?: string };
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) || null : null;

        if (!customer_id || !UUID_RE.test(String(customer_id))) {
            return NextResponse.json({ success: false, error: 'A valid customer_id is required.' }, { status: 400 });
        }

        // Times are computed here on the server, never from the browser.
        const now = new Date();
        const nowIso = now.toISOString();
        let patch: Record<string, any>;

        if (action === 'SUSPEND') {
            const days = Math.floor(Number(body.days ?? 7));
            if (!Number.isFinite(days) || days < 1 || days > 365) {
                return NextResponse.json({ success: false, error: 'days must be between 1 and 365.' }, { status: 400 });
            }
            patch = {
                human_handoff_mode: 'SUSPENDED',
                human_handoff_until: new Date(now.getTime() + days * 86_400_000).toISOString(),
                human_handoff_at: nowIso,
                human_handoff_by: staff,
                human_handoff_reason: reason,
                updated_at: nowIso,
            };
        } else if (action === 'PERMANENT') {
            patch = {
                human_handoff_mode: 'PERMANENT',
                human_handoff_until: null,
                human_handoff_at: nowIso,
                human_handoff_by: staff,
                human_handoff_reason: reason,
                updated_at: nowIso,
            };
        } else if (action === 'RESUME') {
            patch = {
                human_handoff_mode: null,
                human_handoff_until: null,
                human_handoff_at: null,
                human_handoff_by: null,
                human_handoff_reason: null,
                updated_at: nowIso,
            };
        } else {
            return NextResponse.json(
                { success: false, error: 'action must be SUSPEND, PERMANENT or RESUME.' },
                { status: 400 }
            );
        }

        const { data, error } = await supabaseAdmin
            .from('customers')
            .update(patch)
            .eq('id', customer_id)
            .select(HANDOFF_COLUMNS)
            .maybeSingle();

        if (error) {
            console.error('[API /api/human-handoff] update error:', error);
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }
        if (!data) {
            return NextResponse.json({ success: false, error: 'Customer not found.' }, { status: 404 });
        }

        return NextResponse.json({ success: true, handoff: toHandoffState(data as any) }, { headers: NO_STORE });
    } catch (err: any) {
        console.error('[API /api/human-handoff] POST error:', err);
        return NextResponse.json({ success: false, error: err.message || 'Internal Server Error' }, { status: 500 });
    }
}
