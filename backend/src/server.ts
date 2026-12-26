import path from "path";
import dotenv from "dotenv";
import { createApp } from "./app";
import { disconnectDatabase } from "./config/prisma";

if ((process.env.NODE_ENV ?? "development") !== "production") {
  dotenv.config({
    path: path.resolve(__dirname, "..", ".env"),
    override: false,
  });
}

const port = Number(process.env.PORT ?? 5000);
const app = createApp();

const server = app.listen(port, () => {
  console.log(
    `Acadly backend listening on port ${port} (${process.env.NODE_ENV ?? "development"})`
  );
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await disconnectDatabase().catch(() => undefined);
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
