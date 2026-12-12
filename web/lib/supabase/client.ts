"use client";
// Tarayıcı bileşenleri için Supabase istemcisi (iki adımlı doğrulama ekranında kullanılır).
import { createBrowserClient } from "@supabase/ssr";

export const supabaseBrowser = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
