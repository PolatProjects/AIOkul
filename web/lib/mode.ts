// Supabase ayarları (.env.local) varsa gerçek hesaplarla, yoksa yerel demo veritabanıyla çalışır.
export const SUPABASE = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
