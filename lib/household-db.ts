import "server-only";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";

let householdPool: Pool | undefined;

export function getHouseholdPool(): Pool {
  if (process.env.HOUSEHOLD_DB_ENABLED !== "true") {
    throw new Error("Household database connection is disabled");
  }

  if (householdPool) {
    return householdPool;
  }

  const required = [
    "HOUSEHOLD_DB_HOST",
    "HOUSEHOLD_DB_PORT",
    "HOUSEHOLD_DB_NAME",
    "HOUSEHOLD_DB_USER",
    "HOUSEHOLD_DB_PASSWORD",
  ];

  for (const key of required) {
    if (!process.env[key]) {
      throw new Error(`Missing configuration: ${key}`);
    }
  }

  householdPool = new Pool({
    host: process.env.HOUSEHOLD_DB_HOST,
    port: Number(process.env.HOUSEHOLD_DB_PORT),
    database: process.env.HOUSEHOLD_DB_NAME,
    user: process.env.HOUSEHOLD_DB_USER,
    password: process.env.HOUSEHOLD_DB_PASSWORD,
    ssl: {
      ca: readFileSync(
        join(process.cwd(), "household-db-ca.crt"),
        "utf8"
      ),
      rejectUnauthorized: true,
    },
    max: 2,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
  });

  return householdPool;
}
