"use server";

import { eq } from "drizzle-orm";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";

const DEMO_USER_ID = process.env.DEMO_USER_ID ?? "demo-user";
const DEMO_USER_EMAIL =
  process.env.DEMO_USER_EMAIL ?? "demo@study-efficiency.local";
const DEMO_USER_NAME = process.env.DEMO_USER_NAME ?? "Demo User";

export async function getCurrentUserIdOrNull() {
  const db = getDb();
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim();
  const timezone = process.env.APP_TIMEZONE ?? "Asia/Seoul";

  if (!email) {
    return null;
  }

  const name = session?.user?.name?.trim() || DEMO_USER_NAME;
  const image = session?.user?.image ?? null;

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing[0]) {
    await db
      .update(users)
      .set({
        name,
        image,
        timezone,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing[0].id));

    return existing[0].id;
  }

  const inserted = await db
    .insert(users)
    .values({
      email,
      name,
      image,
      timezone,
    })
    .returning({ id: users.id });

  return inserted[0].id;
}

export async function requireAuthenticatedUserId() {
  const userId = await getCurrentUserIdOrNull();

  if (!userId) {
    throw new Error("복습 기능은 로그인 또는 회원가입 후 사용할 수 있습니다.");
  }

  return userId;
}

export async function getOrCreateCurrentUserId() {
  const db = getDb();
  const existingUserId = await getCurrentUserIdOrNull();
  const timezone = process.env.APP_TIMEZONE ?? "Asia/Seoul";

  if (existingUserId) {
    return existingUserId;
  }

  await db
    .insert(users)
    .values({
      id: DEMO_USER_ID,
      email: DEMO_USER_EMAIL,
      name: DEMO_USER_NAME,
      timezone,
    })
    .onConflictDoNothing();

  return DEMO_USER_ID;
}
