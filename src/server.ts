import { readConfig } from "./config.js";
import { createPool } from "./infrastructure/database/pool.js";
import { buildApp } from "./app.js";
const config = readConfig();
const pool = createPool(config.DATABASE_URL);
const app = buildApp(pool, {
  logLevel: config.LOG_LEVEL,
  demoBooking:
    config.API_MODE === "local" || config.ENABLE_DEMO_BOOKING === "true",
  apiToken:
    config.API_MODE === "agentplace" ? config.AGENTPLACE_API_TOKEN : undefined,
});
pool.on("error", () => app.log.error("Idle database connection failed"));
app.addHook("onClose", async () => {
  await pool.end();
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    void app.close();
  });
try {
  await app.listen({ port: config.PORT, host: config.HOST });
} catch {
  app.log.error("Server startup failed");
  await app.close();
  process.exitCode = 1;
}
