import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const COOKIE = "aiokul_uid";

export async function currentUserId(): Promise<string | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  return v && /^[0-9a-f-]{36}$/.test(v) ? v : null;
}

export async function requireUser(): Promise<string> {
  const id = await currentUserId();
  if (!id) redirect("/");
  return id;
}
