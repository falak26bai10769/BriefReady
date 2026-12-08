import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "BriefReady — Zero-Assumption Scoping",
  description: "Turn messy client messages into verified project briefs.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
