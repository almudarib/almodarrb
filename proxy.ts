import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { DEVICE_COOKIE, deviceCookieOptions, readDeviceId, recoverDeviceId } from '@/lib/device';
import { DASHBOARD_PATH, LOGIN_PATH } from '@/lib/paths';
import { verifySessionToken, type AppSession } from '@/lib/session';

function redirectTo(req: NextRequest, pathname: string) {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  url.search = '';
  return NextResponse.redirect(url);
}

/** يجدد كوكي هوية الجهاز، وينقل إليها الطلاب الذين لديهم الكوكي القديمة أو جلسة فقط. */
async function keepDeviceCookie(req: NextRequest, res: NextResponse, session: AppSession | null) {
  const hasCookie = req.cookies.has(DEVICE_COOKIE);
  const isPageLoad = req.headers.get('sec-fetch-dest') === 'document';
  if (hasCookie && !isPageLoad) return;
  const deviceId = readDeviceId(req.cookies) ?? (session ? await recoverDeviceId(session) : null);
  if (deviceId) res.cookies.set(DEVICE_COOKIE, deviceId, deviceCookieOptions);
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // التحقق من التوقيع هنا يطابق تحقق الصفحات، وإلا دخل الطالب في حلقة توجيه عند تغيّر المفتاح
  const session = verifySessionToken(req.cookies.get('app_session')?.value ?? '');

  let res: NextResponse;
  if (pathname.startsWith('/students') && !session) {
    res = redirectTo(req, LOGIN_PATH);
  } else if (pathname.startsWith('/auth/login') && session) {
    res = redirectTo(req, DASHBOARD_PATH);
  } else {
    res = NextResponse.next();
  }

  await keepDeviceCookie(req, res, session);
  return res;
}

export const config = {
  matcher: ['/students/:path*', '/auth/login'],
};
