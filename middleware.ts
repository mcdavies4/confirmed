import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED = ['/admin', '/dashboard', '/onboarding', '/sale', '/staff', '/reports', '/sign', '/bill', '/items', '/close', '/settings', '/money'];

// Pages that need to know who is signed in. Everything else (customer pay pages, counter screen,
// how-to, API routes, which check auth themselves) skips the Supabase round trip.
const NEEDS_AUTH = (path: string) => path === '/' || path === '/login' || PROTECTED.some((p) => path.startsWith(p));

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const path = request.nextUrl.pathname;
  if (!NEEDS_AUTH(path)) return withDevice(request, response);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(toSet: { name: string; value: string; options?: CookieOptions }[]) {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let out = response;
  if (!user && PROTECTED.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    if (path !== '/dashboard') url.searchParams.set('next', path); // come back here after sign-in
    out = NextResponse.redirect(url);
  }

  return withDevice(request, out);
}

// Silent per-phone ID, used to spot a cashier's phone collecting for another business.
function withDevice(request: NextRequest, out: NextResponse) {
  if (!request.cookies.get('cf_device')) {
    out.cookies.set('cf_device', crypto.randomUUID(), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 730,
    });
  }
  return out;
}

export const config = {
  // Skip static files (images, video, sound, fonts) and webhooks/cron entirely.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:png|jpg|jpeg|svg|webp|ico|mp4|webm|wav|mp3|woff2?|webmanifest|txt|xml)$|api/paystack|api/bachs/webhook|api/webhooks|api/cron).*)'],
};
