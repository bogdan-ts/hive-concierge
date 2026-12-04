import { readConfig } from "../../config.js";
import { createPool } from "./pool.js";
import { migrate, seed } from "./migrate.js";
const pool = createPool(readConfig().DATABASE_URL);
try {
  const action = process.argv[2];
  if (action === "migrate") await migrate(pool);
  else if (action === "seed") await seed(pool);
  else throw new Error("Expected migrate or seed");
  console.log(`Database ${action} completed`);
} catch {
  console.error(
    "Database command failed; check database access and migration state",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
