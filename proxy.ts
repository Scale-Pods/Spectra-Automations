import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const JWT_SECRET = process.env.JWT_SECRET || 'your-fallback-secret-change-this';
const secret = new TextEncoder().encode(JWT_SECRET);

/**
 * API routes that work without a login. Keep this list short and explicit.
 *  - /api/public/*       read-only data behind the public share links
 *  - /api/auth/session   answers 401 itself when there is no valid login
 *  - /api/audio-proxy    streams voice notes inside the public share pages
 */
const PUBLIC_API_PREFIXES = ['/api/public/', '/api/auth/session', '/api/audio-proxy'];

export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Every other /api route needs a valid login cookie.
    if (pathname.startsWith('/api')) {
        if (PUBLIC_API_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : p + '/'))) {
            return NextResponse.next();
        }
        const apiToken = request.cookies.get('auth_token')?.value;
        if (!apiToken) {
            return NextResponse.json({ ok: false, error_code: 'UNAUTHENTICATED', message: 'Please sign in.' }, { status: 401 });
        }
        try {
            await jwtVerify(apiToken, secret);
            return NextResponse.next();
        } catch {
            return NextResponse.json({ ok: false, error_code: 'SESSION_EXPIRED', message: 'Your session has expired. Please sign in again.' }, { status: 401 });
        }
    }

    if (
        pathname.startsWith('/_next') ||
        pathname.startsWith('/share') ||
        pathname.startsWith('/favicon.ico') ||
        pathname.includes('.')
    ) {
        return NextResponse.next();
    }

    const token = request.cookies.get('auth_token')?.value;

    if (pathname.startsWith('/dashboard')) {
        const isPublicChat = pathname.startsWith('/dashboard/whatsapp/chat/') && pathname.split('/').length > 4;

        if (isPublicChat) {
            return NextResponse.next();
        }

        if (!token) {
            const response = NextResponse.redirect(new URL('/', request.url));
            return response;
        }

        try {
            await jwtVerify(token, secret);
            return NextResponse.next();
        } catch (error) {
            console.error('Invalid token, redirecting:', error);
            const response = NextResponse.redirect(new URL('/', request.url));
            response.cookies.delete('auth_token');
            return response;
        }
    }

    if (pathname === '/' && token) {
        try {
            await jwtVerify(token, secret);
            return NextResponse.redirect(new URL('/dashboard', request.url));
        } catch (error) {
            // Token invalid, stay on landing page
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/((?!share|_next/static|_next/image|favicon.ico).*)'],
};
