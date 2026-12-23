import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "라스트콜픽 | 계양·검단 마감 할인", template: "%s | 라스트콜픽" },
  description: "계양구·검단신도시 카페, 베이커리, 반찬가게의 마감 할인을 모아 보여드려요.",
  icons: { icon: "/icon-192.png", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "라스트콜픽" },
};

export const viewport: Viewport = { themeColor: "#17573f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <div className="mx-auto flex min-h-dvh max-w-md flex-col">
          <header className="flex items-center justify-between px-4 pt-2">
            <Link href="/" className="flex min-h-11 items-center text-lg font-bold text-brand">
              라스트콜픽
            </Link>
            <Link href="/post" className="flex min-h-11 items-center text-sm text-muted">
              마감 상품 등록
            </Link>
          </header>
          <main className="flex-1 px-4 pb-10 pt-2">{children}</main>
        </div>
      </body>
    </html>
  );
}
