import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./env";

let authClient: SupabaseClient | undefined;

/**
 * Returns a stateless server-side Supabase Auth client configured with the
 * public anon key (least privilege) for verifying user-presented access tokens
 * via `auth.getUser(accessToken)`.
 *
 * Session persistence and auto-refresh are disabled because the backend is
 * stateless and never holds user sessions in memory.
 */
export function getSupabaseAuthClient(): SupabaseClient {
  if (authClient) {
    return authClient;
  }

  const config = getSupabaseConfig();

  authClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return authClient;
}
