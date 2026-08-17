'use server';

import { clearSession } from '@/lib/session';
import { redirect } from 'next/navigation';
import { LOGIN_PATH } from '@/lib/paths';

export async function logoutAction(formData: FormData) {
  await clearSession();
  redirect(LOGIN_PATH);
}
