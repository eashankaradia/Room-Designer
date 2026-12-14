"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cloud save lives in the "My House Dashboard" Supabase project, in its own
 * rd_* tables and the private rd-images bucket. The URL and publishable key are
 * public by design: row-level security keeps every row to its owner.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://vbyqbxvffaqkrltzewjz.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_7QJc9BxBVAOAiU0PqeIXMA_mKLRjFnD";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "room-designer:auth" },
    });
  }
  return client;
}
