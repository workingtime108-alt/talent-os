import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
// The platform sets CURSOR_APP_ID wherever the app is published, and nowhere else.
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
// On globalThis, not in module variables: Next.js loads this module more than once
// and reloads it on edits, and each copy must share one database.
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };

export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

export const sql: Query = async <T,>(text: string, params: unknown[] = []) => {
  if (databaseUrl !== "") return (await pool().query(text, params)).rows as T[];
  return (await (await local()).query<T>(text, params)).rows;
};

export async function transaction<R>(fn: (q: Query) => Promise<R>): Promise<R> {
  if (databaseUrl === "") {
    return (await local()).transaction(async (tx) =>
      fn(async <T,>(text: string, params: unknown[] = []) => (await tx.query<T>(text, params)).rows),
    ) as Promise<R>;
  }
  const client = await pool().connect();
  try {
    await client.query("begin");
    const result = await fn(async <T,>(text: string, params: unknown[] = []) => (await client.query(text, params)).rows as T[]);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

function pool() {
  if (!cache.dbPool) {
    cache.dbPool = new pg.Pool({ connectionString: databaseUrl, max: 5 });
    // Without a listener, a dropped idle connection would stop a long-running server.
    cache.dbPool.on("error", () => console.error("An idle database connection was lost"));
  }
  return cache.dbPool;
}

function local(): Promise<PGlite> {
  // A build on the host can briefly run without DATABASE_URL, and the platform builds
  // it again, so only the published server refuses.
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if ((published || process.env.NODE_ENV === "production") && !building) {
    throw new Error("DATABASE_URL is not set. A production server needs Postgres, or its data would be lost on restart");
  }
  return (cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  }));
}

async function startLocal(): Promise<PGlite> {
  // Two processes writing one PGlite folder corrupt it, and production builds run
  // several workers, so production builds and servers get a fresh in-memory database.
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
