import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { jwtVerify } from 'jose';

export const dynamic = 'force-dynamic';

/**
 * Server-side proxy to the n8n "[FIX] Outreach Templates API" (spec sections 2 and 7).
 * The API key stays on the server and `reviewer_email` always comes from the session.
 *
 * Env:
 *   OUTREACH_TEMPLATES_API_URL  default: https://n8n.srv1010832.hstgr.cloud/webhook/spectra-outreach-templates-api
 *   SPECTRA_API_KEY_HEADER      header name from the "Spectra Templates API key" credential (default x-api-key)
 *   SPECTRA_API_KEY             the key value
 */
const JWT_SECRET = process.env.JWT_SECRET || 'your-fallback-secret-change-this';
const secret = new TextEncoder().encode(JWT_SECRET);
const DEFAULT_URL = 'https://n8n.srv1010832.hstgr.cloud/webhook/spectra-outreach-templates-api';
const NO_STORE = { 'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0' };

const ALLOWED_ACTIONS = new Set([
    'LIST', 'GET', 'PREVIEW', 'UPDATE', 'APPROVE', 'UNAPPROVE', 'PUSH_CAMPAIGN',
    'SEQUENCE_OVERVIEW', 'LIST_LEADS', 'GET_LEAD', 'STOP_LEAD', 'RESUME_LEAD', 'SET_SEQUENCE_PAUSED',
]);

async function getReviewerEmail(): Promise<string | null> {
    try {
        const token = (await cookies()).get('auth_token')?.value;
        if (!token) return null;
        const { payload } = await jwtVerify(token, secret);
        return String(payload.email || '').trim().toLowerCase() || null;
    } catch {
        return null;
    }
}

export async function POST(request: NextRequest) {
    const reviewer = await getReviewerEmail();
    if (!reviewer) {
        return NextResponse.json(
            { ok: false, error_code: 'REVIEWER_REQUIRED', message: 'Please sign in again.' },
            { status: 401, headers: NO_STORE }
        );
    }
    const apiKey = process.env.SPECTRA_API_KEY;
    if (!apiKey) {
        return NextResponse.json(
            { ok: false, error_code: 'NOT_CONFIGURED', message: 'Outreach is not set up yet (SPECTRA_API_KEY is missing on the server).' },
            { status: 503, headers: NO_STORE }
        );
    }

    let body: Record<string, any>;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ ok: false, error_code: 'INVALID_ACTION', message: 'Invalid request body.' }, { status: 400, headers: NO_STORE });
    }
    if (!body || !ALLOWED_ACTIONS.has(String(body.action))) {
        return NextResponse.json({ ok: false, error_code: 'INVALID_ACTION', message: 'Unsupported action.' }, { status: 400, headers: NO_STORE });
    }

    const payload = { ...body, reviewer_email: reviewer };

    try {
        const resp = await fetch(process.env.OUTREACH_TEMPLATES_API_URL || DEFAULT_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                [process.env.SPECTRA_API_KEY_HEADER || 'x-api-key']: apiKey,
            },
            body: JSON.stringify(payload),
            cache: 'no-store',
            signal: AbortSignal.timeout(90_000), // push to Instantly can be slow
        });
        const data = await resp.json().catch(() => null);
        if (!data) {
            return NextResponse.json(
                { ok: false, error_code: 'BAD_GATEWAY', message: `Outreach service returned HTTP ${resp.status}.` },
                { status: 502, headers: NO_STORE }
            );
        }
        return NextResponse.json(data, { status: resp.status, headers: NO_STORE });
    } catch (err: any) {
        console.error('[API /api/outreach] error:', err);
        return NextResponse.json(
            { ok: false, error_code: 'NETWORK_ERROR', message: "Couldn't reach the server. Nothing was saved." },
            { status: 502, headers: NO_STORE }
        );
    }
}
