import type { Metadata } from "next";
import { Geist_Mono, Noto_Sans_KR } from "next/font/google";

import AppChrome from "@/components/AppChrome";
import { HiddenYouTubePlayer } from "@/components/HiddenYouTubePlayer";
import { StudySessionRuntime } from "@/components/StudySessionRuntime";
import NextAuthSessionProvider from "@/providers/NextAuthSessionProvider";

import "./globals.css";

const bodyFont = Noto_Sans_KR({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const displayFont = Noto_Sans_KR({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const monoFont = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Study Flow",
  description: "집중 시간과 복습 흐름을 함께 설계하는 학습 훈련 웹앱",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${bodyFont.variable} ${displayFont.variable} ${monoFont.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextAuthSessionProvider>
          <StudySessionRuntime />
          <HiddenYouTubePlayer />
          <AppChrome>{children}</AppChrome>
        </NextAuthSessionProvider>
      </body>
    </html>
  );
}
