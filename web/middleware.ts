import { NextResponse } from 'next/server';

// The auth token lives in localStorage (client-side), so route protection is
// enforced by app/(authenticated)/layout.tsx, which can read it. Middleware
// cannot see localStorage — it previously redirected every route, including
// /auth/signin, to itself in a loop.
export function middleware() {
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
