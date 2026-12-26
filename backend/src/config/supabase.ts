import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./env";

let authClient: SupabaseClient | undefined;
let storageClient: SupabaseClient | undefined;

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

/**
 * Returns a server-only Supabase client authenticated with the service-role
 * key strictly for private Supabase Storage object operations (upload, signed
 * URL generation, delete). NEVER expose this client or key to frontend code.
 */
export function getSupabaseStorageClient(): {
  client: SupabaseClient;
  bucket: string;
  maxAttachmentBytes: number;
} {
  const config = getSupabaseConfig();
  if (!config.serviceRoleKey) {
    throw new Error(
      "Missing required server environment variable SUPABASE_SERVICE_ROLE_KEY for Supabase Storage operations."
    );
  }

  if (!storageClient) {
    storageClient = createClient(config.url, config.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return {
    client: storageClient,
    bucket: config.storageBucket,
    maxAttachmentBytes: config.maxAttachmentBytes,
  };
}
