import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { jwtVerify } from 'jose';

export const dynamic = 'force-dynamic';

/**
 * Server-side proxy to the n8n "[FIX] Staff Chat API" (spec section 8).
 * The API key never reaches the browser, and `staff_email` always comes from the
 * signed-in session, never from the request body.
 *
 * Env:
 *   STAFF_CHAT_API_URL      default: https://n8n.srv1010832.hstgr.cloud/webhook/spectra-staff-chat
 *   SPECTRA_API_KEY_HEADER  header name from the "Spectra Templates API key" credential (default x-api-key)
 *   SPECTRA_API_KEY         the key value
 */
const JWT_SECRET = process.env.JWT_SECRET || 'your-fallback-secret-change-this';
const secret = new TextEncoder().encode(JWT_SECRET);

const DEFAULT_URL = 'https://n8n.srv1010832.hstgr.cloud/webhook/spectra-staff-chat';
const ALLOWED_ACTIONS = new Set(['GET_CHAT', 'SEND_MESSAGE']);
const NO_STORE = { 'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0' };

async function getStaffEmail(): Promise<string | null> {
    try {
        const token = (await cookies()).get('auth_token')?.value;
        if (!token) return null;
        const { payload } = await jwtVerify(token, secret);
        const email = String(payload.email || '').trim().toLowerCase();
        return email || null;
    } catch {
        return null;
    }
}

export async function POST(request: NextRequest) {
    const staff = await getStaffEmail();
    if (!staff) {
        return NextResponse.json(
            { ok: false, error_code: 'STAFF_REQUIRED', message: 'Please sign in again.' },
            { status: 401, headers: NO_STORE }
        );
    }

    const apiKey = process.env.SPECTRA_API_KEY;
    if (!apiKey) {
        return NextResponse.json(
            {
                ok: false,
                error_code: 'STAFF_CHAT_NOT_CONFIGURED',
                message: 'Staff chat is not set up yet (SPECTRA_API_KEY is missing on the server).',
            },
            { status: 503, headers: NO_STORE }
        );
    }

    let body: Record<string, any>;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { ok: false, error_code: 'INVALID_ACTION', message: 'Invalid request body.' },
            { status: 400, headers: NO_STORE }
        );
    }

    if (!body || !ALLOWED_ACTIONS.has(String(body.action))) {
        return NextResponse.json(
            { ok: false, error_code: 'INVALID_ACTION', message: 'Unsupported action.' },
            { status: 400, headers: NO_STORE }
        );
    }

    // Identity is forced from the session.
    const payload = { ...body, staff_email: staff };
    delete (payload as any).reviewer_email;

    try {
        const resp = await fetch(process.env.STAFF_CHAT_API_URL || DEFAULT_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                [process.env.SPECTRA_API_KEY_HEADER || 'x-api-key']: apiKey,
            },
            body: JSON.stringify(payload),
            cache: 'no-store',
            signal: AbortSignal.timeout(45_000),
        });
        const data = await resp.json().catch(() => null);
        if (!data) {
            return NextResponse.json(
                { ok: false, error_code: 'BAD_GATEWAY', message: `Staff chat service returned HTTP ${resp.status}.` },
                { status: 502, headers: NO_STORE }
            );
        }
        return NextResponse.json(data, { status: resp.status, headers: NO_STORE });
    } catch (err: any) {
        console.error('[API /api/staff-chat] error:', err);
        return NextResponse.json(
            { ok: false, error_code: 'NETWORK_ERROR', message: "Couldn't reach the staff chat service. Nothing was sent." },
            { status: 502, headers: NO_STORE }
        );
    }
}
