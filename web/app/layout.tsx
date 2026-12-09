import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AIOkul",
  description: "YKS hazırlık ve AI öğretmenli dijital okul",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
