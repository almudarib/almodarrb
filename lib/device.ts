import { randomBytes } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AppSession } from '@/lib/session';

/**
 * هوية الجهاز: كوكي httpOnly ينشئها الخادم.
 * الكوكيز التي ينشئها JavaScript يحذفها Safari بعد 7 أيام، فكان الطالب
 * يفقد هوية جهازه ويُرفض دخوله بعد تسجيل الخروج.
 */
export const DEVICE_COOKIE = 'app_device';
/** الكوكي القديمة التي كان ينشئها المتصفح؛ تُقرأ فقط لنقل الطلاب الحاليين. */
export const LEGACY_DEVICE_COOKIE = 'almodereb_device_fp';

/** عمر الجلسة. يُستخدم أيضًا لحساب وقت إصدارها من exp، فلا تغيّره دون مراجعة pickSessionDevice. */
export const STUDENT_SESSION_MAX_AGE = 365 * 24 * 60 * 60 * 10;

/** سماحية فرق التوقيت بين خادم التطبيق وقاعدة البيانات. */
const CLOCK_SKEW_MS = 2 * 60 * 1000;

export const deviceCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 400 * 24 * 60 * 60, // الحد الأقصى الذي تسمح به المتصفحات، ويتجدد مع كل زيارة
  secure: process.env.NODE_ENV === 'production',
};

type CookieReader = { get(name: string): { value: string } | undefined };

export function newDeviceId(): string {
  return randomBytes(32).toString('hex');
}

/** يقرأ هوية الجهاز من الكوكي الجديدة، وإلا فمن القديمة. */
export function readDeviceId(cookies: CookieReader): string | null {
  for (const name of [DEVICE_COOKIE, LEGACY_DEVICE_COOKIE]) {
    const value = cookies.get(name)?.value ?? '';
    if (/^[a-f0-9]{64}$/.test(value)) return value;
  }
  return null;
}

export type DeviceRow = {
  device_fingerprint?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
};

function parseDbTime(value: string): number {
  // العمود TIMESTAMP بلا منطقة زمنية، وقيمته UTC
  return Date.parse(/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(value) ? value : `${value}Z`);
}

/**
 * يختار الجهاز الذي صدرت منه الجلسة، أو null إن لم يكن ذلك مؤكدًا.
 * إذا رُبط الجهاز بعد إصدار الجلسة، فقد نقلت الإدارة الحساب إلى جهاز آخر،
 * ولا يجوز أن يأخذ الجهاز القديم هوية الجديد.
 */
export function pickSessionDevice(rows: DeviceRow[], session: Pick<AppSession, 'exp'>): string | null {
  const active = rows.filter((r) => r.is_active === true && r.device_fingerprint);
  if (active.length !== 1) return null;
  const { device_fingerprint, created_at } = active[0]!;
  if (!created_at) return null;
  const boundAt = parseDbTime(created_at);
  const issuedAt = (session.exp - STUDENT_SESSION_MAX_AGE) * 1000;
  if (!Number.isFinite(boundAt) || boundAt > issuedAt + CLOCK_SKEW_MS) return null;
  return device_fingerprint ?? null;
}

/** يستعيد هوية الجهاز لطالب جلسته صالحة وفقد متصفحه الكوكي القديمة. */
export async function recoverDeviceId(session: AppSession): Promise<string | null> {
  try {
    const { data, error } = await createAdminClient()
      .from('student_devices')
      .select('device_fingerprint,is_active,created_at')
      .eq('student_id', session.id);
    if (error) return null;
    return pickSessionDevice((data ?? []) as DeviceRow[], session);
  } catch {
    return null;
  }
}
