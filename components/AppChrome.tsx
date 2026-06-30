"use client";

import { type ReactNode, useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";

import Footer from "@/components/footer";
import Header from "@/components/header";
import { useStudyStore } from "@/store/studyStore";

const FOCUS_ALLOWED_PATHS = ["/study", "/review"] as const;

function isFocusAllowedPath(pathname: string) {
  return FOCUS_ALLOWED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

export default function AppChrome({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const focusLockActive = useStudyStore((state) => state.focusLockActive);
  const routineMode = useStudyStore((state) => state.routineMode);
  const phase = useStudyStore((state) => state.phase);
  const generalSessionActive =
    routineMode === "general" &&
    (phase === "study" || phase === "break" || phase === "review");
  const immersiveLockActive = focusLockActive || generalSessionActive;

  const shouldRedirect = useMemo(
    () => immersiveLockActive && !isFocusAllowedPath(pathname),
    [immersiveLockActive, pathname]
  );

  useEffect(() => {
    if (shouldRedirect) {
      router.replace("/study");
    }
  }, [router, shouldRedirect]);

  const showChrome = !immersiveLockActive;

  return (
    <>
      {showChrome ? <Header /> : null}
      <div className="flex-1">{shouldRedirect ? null : children}</div>
      {showChrome ? <Footer /> : null}
    </>
  );
}
