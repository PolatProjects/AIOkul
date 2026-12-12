// Sunucu bileşenleri, server action'lar ve route handler'lar için Supabase istemcisi.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Sunucu bileşeninden çağrıldıysa çerez yazılamaz; oturumu proxy yeniler.
        }
      },
    },
  });
}

export type Claims = { sub: string; email?: string; aal?: string; role?: string; [k: string]: unknown };

/** Oturumu doğrulanmış kişinin JWT bilgileri (istek başına bir kez). Doğrulanamazsa null. */
export const currentClaims = cache(async (): Promise<Claims | null> => {
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return data.claims as Claims;
});
