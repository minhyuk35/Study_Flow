/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { LogOut } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";

import { Button } from "@/components/ui/button";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="currentColor"
        d="M21.35 11.1H12v2.98h5.36c-.23 1.47-1.9 4.32-5.36 4.32-3.23 0-5.86-2.67-5.86-5.97s2.63-5.97 5.86-5.97c1.84 0 3.07.78 3.77 1.46l2.57-2.5C16.71 3.92 14.6 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.64-3.65 8.64-8.79 0-.59-.06-1.04-.14-1.11Z"
      />
    </svg>
  );
}

export default function AuthButtons() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <div className="flex items-center gap-2 text-sm text-white/54">
        <span className="editor-chip">세션 확인 중</span>
      </div>
    );
  }

  if (session?.user) {
    const initial = session.user.name?.trim().charAt(0) || "S";

    return (
      <div className="flex items-center gap-2 sm:gap-3">
        <Link href="/profile" className="hidden items-center gap-3 lg:flex">
          {session.user.image ? (
            <img
              src={session.user.image}
              alt={session.user.name ?? "프로필 이미지"}
              className="size-10 rounded-full border border-white/10 object-cover"
            />
          ) : (
            <div className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/6 text-sm font-semibold text-white">
              {initial}
            </div>
          )}

          <div className="text-right">
            <p className="text-sm font-semibold text-white transition hover:text-white/82">
              {session.user.name ?? "Google 사용자"}
            </p>
            <p className="max-w-[16rem] truncate text-xs text-white/54">
              {session.user.email}
            </p>
          </div>
        </Link>

        <Link href="/profile" className="lg:hidden">
          {session.user.image ? (
            <img
              src={session.user.image}
              alt={session.user.name ?? "?꾨줈???대?吏"}
              className="size-10 rounded-full border border-white/10 object-cover"
            />
          ) : (
            <div className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/6 text-sm font-semibold text-white">
              {initial}
            </div>
          )}
        </Link>

        <Button
          type="button"
          variant="ghost"
          className="h-10 rounded-full border border-white/10 px-3 text-white hover:bg-white/8 hover:text-white sm:px-4"
          onClick={() => signOut({ callbackUrl: "/" })}
        >
          <LogOut />
          로그아웃
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button
        type="button"
        variant="ghost"
        className="h-10 rounded-full border border-white/10 px-3 text-white hover:bg-white/8 hover:text-white sm:px-4"
        onClick={() => signIn("google", { callbackUrl: "/" })}
      >
        <GoogleMark />
        로그인
      </Button>

      <Button
        type="button"
        className="h-10 rounded-full bg-white px-3 text-slate-950 hover:bg-white/88 sm:px-4"
        onClick={() => signIn("google", { callbackUrl: "/" })}
      >
        <GoogleMark />
        회원가입
      </Button>
    </div>
  );
}
