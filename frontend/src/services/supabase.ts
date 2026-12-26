import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let supabaseClient: SupabaseClient | null = null;

function readPublicSupabaseConfig(): { url: string; anonKey: string } {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url) {
    throw new Error(
      "Missing required frontend environment variable VITE_SUPABASE_URL. Check frontend/.env.example."
    );
  }

  if (!anonKey) {
    throw new Error(
      "Missing required frontend environment variable VITE_SUPABASE_ANON_KEY. Check frontend/.env.example."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "VITE_SUPABASE_URL must be a valid URL (e.g. https://<project-ref>.supabase.co)."
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      "VITE_SUPABASE_URL must use https:// (or http:// for local Supabase CLI)."
    );
  }

  return { url, anonKey };
}

/**
 * Returns the singleton browser Supabase client configured strictly with the
 * public anon key and PKCE OAuth flow.
 *
 * Never pass or reference SUPABASE_SERVICE_ROLE_KEY in frontend code.
 */
export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) {
    return supabaseClient;
  }

  const { url, anonKey } = readPublicSupabaseConfig();

  supabaseClient = createClient(url, anonKey, {
    auth: {
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });

  return supabaseClient;
}
