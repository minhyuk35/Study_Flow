import Link from "next/link";

import AuthButtons from "@/components/header/auth-button";
import Navbar from "@/components/header/Navbar";

function LogoMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-full border border-white/12 bg-white/6 text-sm font-semibold text-white">
        S
      </div>
      <div>
        <p className="text-base font-semibold tracking-[-0.03em] text-white">
          Study Flow
        </p>
        <p className="text-xs text-white/46">집중을 훈련하는 복습 루틴</p>
      </div>
    </div>
  );
}

export default function Header() {
  return (
    <header className="border-b border-white/10">
      <div className="page-shell flex min-h-18 flex-wrap items-center justify-between gap-4 px-4 py-4 md:grid md:grid-cols-[auto_1fr_auto] md:gap-6 md:px-8">
        <Link href="/" className="justify-self-start">
          <LogoMark />
        </Link>

        <div className="hidden md:block">
          <Navbar />
        </div>

        <div className="justify-self-end">
          <AuthButtons />
        </div>
      </div>

      <div className="page-shell px-4 pb-4 md:hidden md:px-8">
        <Navbar />
      </div>
    </header>
  );
}
