import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-white/10">
      <div className="page-shell flex flex-col gap-3 px-5 py-6 text-sm text-white/52 md:flex-row md:items-end md:justify-between md:px-8">
        <div className="space-y-1">
          <p>Study Flow는 집중 루틴과 복습 흐름을 정리해 주는 학습 서비스입니다.</p>
          <p className="text-xs text-white/38">© 2026 Study Flow</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/44">
          <Link href="/" className="transition hover:text-white">
            홈
          </Link>
          <Link href="/study" className="transition hover:text-white">
            공부
          </Link>
          <Link href="/review" className="transition hover:text-white">
            복습
          </Link>
          <Link href="/privacy" className="transition hover:text-white">
            개인정보처리방침
          </Link>
          <Link href="/terms" className="transition hover:text-white">
            서비스약관
          </Link>
        </div>
      </div>
    </footer>
  );
}
