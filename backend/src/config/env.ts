import path from "path";
import dotenv from "dotenv";

export type NodeEnv = "development" | "test" | "production";

export interface DatabaseEnvConfig {
  nodeEnv: NodeEnv;
  isDevelopment: boolean;
  isTest: boolean;
  isProduction: boolean;
  databaseUrl: string;
  directUrl: string | undefined;
  logQueries: boolean;
}

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string | undefined;
  storageBucket: string;
  maxAttachmentBytes: number;
}

const VALID_NODE_ENVS: ReadonlySet<string> = new Set([
  "development",
  "test",
  "production",
]);

const POSTGRES_PROTOCOLS: ReadonlySet<string> = new Set([
  "postgres:",
  "postgresql:",
]);

let envLoaded = false;

/**
 * Loads local `.env` files outside production without overriding existing
 * process environment variables injected by the shell or hosting platform.
 */
function loadLocalEnvFile(): void {
  if (envLoaded) {
    return;
  }
  envLoaded = true;

  const currentEnv = process.env.NODE_ENV ?? "development";
  if (currentEnv === "production") {
    return;
  }

  const backendRoot = path.resolve(__dirname, "..", "..");
  const envFileName = currentEnv === "test" ? ".env.test" : ".env";

  dotenv.config({
    path: path.join(backendRoot, envFileName),
    override: false,
  });

  // Allow `.env.test` setups to fall back to `.env` if test vars are absent.
  if (currentEnv === "test") {
    dotenv.config({
      path: path.join(backendRoot, ".env"),
      override: false,
    });
  }
}

function parseNodeEnv(raw: string | undefined): NodeEnv {
  const normalized = (raw ?? "development").trim().toLowerCase();
  if (!VALID_NODE_ENVS.has(normalized)) {
    throw new Error(
      `Invalid NODE_ENV value "${normalized}". Expected one of: development, test, production.`
    );
  }
  return normalized as NodeEnv;
}

function validatePostgresUrl(name: string, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(
      `Missing required environment variable ${name}. Check backend/.env.example for the expected format.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `Environment variable ${name} is not a valid URL. Expected format: postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public`
    );
  }

  if (!POSTGRES_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(
      `Environment variable ${name} must use a PostgreSQL protocol (postgresql:// or postgres://).`
    );
  }

  if (!parsed.hostname) {
    throw new Error(
      `Environment variable ${name} must include a valid database hostname.`
    );
  }

  return trimmed;
}

/**
 * Returns a redacted description of a PostgreSQL connection URL safe for logs.
 * Never includes credentials or query parameters.
 */
export function describeDatabaseTarget(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const port = parsed.port ? `:${parsed.port}` : "";
    const database = parsed.pathname.replace(/^\//, "") || "(default)";
    return `${parsed.hostname}${port}/${database}`;
  } catch {
    return "[invalid-database-url]";
  }
}

let cachedConfig: DatabaseEnvConfig | null = null;

/**
 * Lazily loads, validates, and caches database-related environment configuration.
 * Credentials are never included in thrown error messages.
 */
export function getDatabaseConfig(): DatabaseEnvConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  loadLocalEnvFile();

  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  const rawDatabaseUrl = process.env.DATABASE_URL;
  if (!rawDatabaseUrl) {
    throw new Error(
      "Missing required environment variable DATABASE_URL. Copy backend/.env.example to backend/.env (development) or configure it in your hosting environment (production)."
    );
  }

  const databaseUrl = validatePostgresUrl("DATABASE_URL", rawDatabaseUrl);

  const rawDirectUrl = process.env.DIRECT_URL;
  const directUrl =
    rawDirectUrl && rawDirectUrl.trim().length > 0
      ? validatePostgresUrl("DIRECT_URL", rawDirectUrl)
      : undefined;

  const logQueries =
    nodeEnv === "development" &&
    (process.env.PRISMA_LOG_QUERIES ?? "").toLowerCase() === "true";

  cachedConfig = {
    nodeEnv,
    isDevelopment: nodeEnv === "development",
    isTest: nodeEnv === "test",
    isProduction: nodeEnv === "production",
    databaseUrl,
    directUrl,
    logQueries,
  };

  return cachedConfig;
}

let cachedSupabaseConfig: SupabaseEnvConfig | null = null;

function validateSupabaseUrl(value: string): string {
  const trimmed = value.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "Environment variable SUPABASE_URL is not a valid URL. Expected format: https://<project-ref>.supabase.co"
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      "Environment variable SUPABASE_URL must use https:// (or http:// for local Supabase CLI)."
    );
  }

  return trimmed;
}

/**
 * Lazily loads, validates, and caches Supabase Auth configuration.
 * Secrets are never included in thrown error messages.
 */
export function getSupabaseConfig(): SupabaseEnvConfig {
  if (cachedSupabaseConfig) {
    return cachedSupabaseConfig;
  }

  loadLocalEnvFile();

  const rawUrl = process.env.SUPABASE_URL;
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(
      "Missing required environment variable SUPABASE_URL. Check backend/.env.example for the expected format."
    );
  }

  const rawAnonKey = process.env.SUPABASE_ANON_KEY;
  if (!rawAnonKey || !rawAnonKey.trim()) {
    throw new Error(
      "Missing required environment variable SUPABASE_ANON_KEY. Check backend/.env.example for the expected format."
    );
  }

  const rawServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const storageBucket =
    process.env.SUPABASE_STORAGE_BUCKET?.trim() || "acadly-resources";
  const rawMaxMb = Number(process.env.MAX_ATTACHMENT_SIZE_MB ?? "10");
  const maxMb =
    Number.isFinite(rawMaxMb) && rawMaxMb >= 1 && rawMaxMb <= 50
      ? rawMaxMb
      : 10;

  cachedSupabaseConfig = {
    url: validateSupabaseUrl(rawUrl),
    anonKey: rawAnonKey.trim(),
    serviceRoleKey: rawServiceRoleKey || undefined,
    storageBucket,
    maxAttachmentBytes: Math.round(maxMb * 1024 * 1024),
  };

  return cachedSupabaseConfig;
}
