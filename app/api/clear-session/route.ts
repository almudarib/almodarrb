import { clearSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { LOGIN_PATH } from "@/lib/paths";

export async function GET() {
  // هنا مسموح تماماً لـ Next.js بحذف أو تعديل الكوكيز!
  await clearSession();

  // بعد حذف الجلسة بنجاح، يتم التوجيه لصفحة الدخول
  redirect(LOGIN_PATH);
}
