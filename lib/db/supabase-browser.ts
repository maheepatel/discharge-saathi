"use client";

import { createBrowserClient } from "@supabase/ssr";

// Browser client with the publishable key only. RLS decides what it can read.
// Nothing secret may be imported here.
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createBrowserClient(url, key);
}
