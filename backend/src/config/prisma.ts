import { Prisma, PrismaClient } from "@prisma/client";
import { describeDatabaseTarget, getDatabaseConfig } from "./env";

const globalForPrisma = globalThis as unknown as {
  acadlyPrisma: PrismaClient | undefined;
};

let modulePrismaClient: PrismaClient | undefined;

/**
 * Error raised when connecting to or verifying connectivity with PostgreSQL fails.
 * Always contains a sanitized message free of database credentials.
 */
export class DatabaseConnectionError extends Error {
  public readonly code: string;
  public readonly target: string;

  constructor(message: string, code: string, target: string) {
    super(message);
    this.name = "DatabaseConnectionError";
    this.code = code;
    this.target = target;
  }
}

export interface DatabaseHealthResult {
  ok: boolean;
  target: string;
  latencyMs: number;
  error?: string;
  code?: string;
}

function getLogLevels(
  isDevelopment: boolean,
  logQueries: boolean
): Prisma.LogLevel[] {
  if (isDevelopment) {
    return logQueries ? ["query", "warn", "error"] : ["warn", "error"];
  }
  return ["error"];
}

function sanitizeDatabaseError(
  error: unknown,
  target: string
): DatabaseConnectionError {
  if (error instanceof DatabaseConnectionError) {
    return error;
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    const inferredCode =
      error.errorCode ??
      (error.message.includes("Can't reach database server")
        ? "P1001"
        : error.message.includes("Authentication failed")
          ? "P1000"
          : error.message.includes("does not exist")
            ? "P1003"
            : error.message.includes("Timed out")
              ? "P1002"
              : undefined);

    switch (inferredCode) {
      case "P1000":
        return new DatabaseConnectionError(
          `Database authentication failed for ${target}. Verify credentials in DATABASE_URL.`,
          "P1000",
          target
        );
      case "P1001":
        return new DatabaseConnectionError(
          `Cannot reach PostgreSQL server at ${target}. Ensure the database is running and accessible.`,
          "P1001",
          target
        );
      case "P1002":
        return new DatabaseConnectionError(
          `Timed out while connecting to PostgreSQL at ${target}.`,
          "P1002",
          target
        );
      case "P1003":
        return new DatabaseConnectionError(
          `Target database does not exist at ${target}.`,
          "P1003",
          target
        );
      case "P1012":
      case "P1013":
        return new DatabaseConnectionError(
          "DATABASE_URL is invalid. Check backend/.env.example for the expected PostgreSQL URL format.",
          inferredCode,
          target
        );
      case "P1017":
        return new DatabaseConnectionError(
          `PostgreSQL server at ${target} closed the connection unexpectedly.`,
          "P1017",
          target
        );
      default:
        return new DatabaseConnectionError(
          `Failed to initialize database connection to ${target}.`,
          inferredCode ?? "INIT_ERROR",
          target
        );
    }
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return new DatabaseConnectionError(
      `Database request failed (${error.code}) while connecting to ${target}.`,
      error.code,
      target
    );
  }

  if (error instanceof Prisma.PrismaClientRustPanicError) {
    return new DatabaseConnectionError(
      `Database engine encountered an unexpected error while connecting to ${target}.`,
      "RUST_PANIC",
      target
    );
  }

  return new DatabaseConnectionError(
    `Unable to connect to PostgreSQL at ${target}. Verify network access and environment configuration.`,
    "UNKNOWN_CONNECTION_ERROR",
    target
  );
}

function createPrismaClient(): PrismaClient {
  const config = getDatabaseConfig();

  return new PrismaClient({
    datasources: {
      db: {
        url: config.databaseUrl,
      },
    },
    log: getLogLevels(config.isDevelopment, config.logQueries),
  });
}

/**
 * Returns the single shared PrismaClient instance for the backend process.
 * Cached both at module scope (all environments) and on `globalThis` in
 * non-production environments to prevent duplicate clients across hot reloads.
 */
export function getPrismaClient(): PrismaClient {
  if (modulePrismaClient) {
    return modulePrismaClient;
  }

  if (globalForPrisma.acadlyPrisma) {
    modulePrismaClient = globalForPrisma.acadlyPrisma;
    return modulePrismaClient;
  }

  const client = createPrismaClient();
  const config = getDatabaseConfig();

  modulePrismaClient = client;
  if (!config.isProduction) {
    globalForPrisma.acadlyPrisma = client;
  }

  return client;
}

/**
 * Establishes the database connection and verifies reachability with `SELECT 1`.
 * Throws a sanitized DatabaseConnectionError if the connection fails.
 */
export async function connectDatabase(): Promise<void> {
  const config = getDatabaseConfig();
  const target = describeDatabaseTarget(config.databaseUrl);
  const client = getPrismaClient();

  try {
    await client.$connect();
    await client.$queryRaw`SELECT 1`;
  } catch (error) {
    throw sanitizeDatabaseError(error, target);
  }
}

/**
 * Gracefully disconnects the active PrismaClient instance, if initialised.
 */
export async function disconnectDatabase(): Promise<void> {
  const client = modulePrismaClient ?? globalForPrisma.acadlyPrisma;
  if (!client) {
    return;
  }

  modulePrismaClient = undefined;
  globalForPrisma.acadlyPrisma = undefined;
  await client.$disconnect();
}

/**
 * Lightweight connectivity check suitable for startup diagnostics or future
 * health checks. Never leaks database credentials.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  let target = "[unconfigured]";
  const startedAt = Date.now();

  try {
    const config = getDatabaseConfig();
    target = describeDatabaseTarget(config.databaseUrl);
    const client = getPrismaClient();

    await client.$queryRaw`SELECT 1`;

    return {
      ok: true,
      target,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    const sanitized =
      error instanceof DatabaseConnectionError
        ? error
        : error instanceof Error &&
            (error.message.includes("DATABASE_URL") ||
              error.message.includes("DIRECT_URL") ||
              error.message.includes("NODE_ENV"))
          ? new DatabaseConnectionError(error.message, "CONFIG_ERROR", target)
          : sanitizeDatabaseError(error, target);

    return {
      ok: false,
      target,
      latencyMs: Date.now() - startedAt,
      code: sanitized.code,
      error: sanitized.message,
    };
  }
}
