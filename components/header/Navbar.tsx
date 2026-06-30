"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "홈" },
  { href: "/study", label: "공부" },
  { href: "/review", label: "복습" },
  { href: "/reviews", label: "복습 기록" },
  { href: "/glossary", label: "단어장" },
] as const;

export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="-mx-1 flex items-center gap-4 overflow-x-auto px-1 pb-1 text-sm text-white/58 md:justify-center md:overflow-visible md:px-0">
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "relative shrink-0 pb-1 transition hover:text-white",
              isActive && "text-white"
            )}
          >
            {item.label}
            <span
              className={cn(
                "absolute inset-x-0 -bottom-0.5 h-px bg-white/70 transition",
                isActive ? "opacity-100" : "opacity-0"
              )}
            />
          </Link>
        );
      })}
    </nav>
  );
}
