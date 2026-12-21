import { execSync } from "node:child_process";

console.log("[prepare-db] applying committed Prisma migrations");
try {
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
  console.log("[prepare-db] database migrations are up to date");
} catch (error) {
  console.error(
    "[prepare-db] migration failed; refusing to alter the schema with db push or mark migrations as applied"
  );
  process.exitCode = error.status || 1;
}
