import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

export const db = databaseUrl
  ? drizzle({
      client: neon(databaseUrl),
      schema,
    })
  : null;

export function getDb() {
  if (!db) {
    throw new Error("DATABASE_URL 환경 변수가 설정되지 않았습니다.");
  }

  return db;
}

export function getDbOrNull() {
  return db;
}
