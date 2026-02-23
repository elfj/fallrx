import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FallRx — AI-Powered Fall Prevention Prescription",
  description:
    "Evidence-based smart fall prevention exercise prescription generator powered by AI",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
