import "dotenv/config";
import { execSync } from "node:child_process";

export default function setup() {
  const url = process.env.TEST_DATABASE_URL;

  // no test database configured: database tests are skipped anyway
  if (!url) return;

  execSync("npx prisma migrate reset --force", {
    // point Prisma at the test database for this command only
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
}