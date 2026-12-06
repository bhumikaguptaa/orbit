import "./globals.css";
import type { Metadata } from "next";
import Providers from "./providers";
import WalletBadge from "@/components/WalletBadge";
import { Inter, Space_Grotesk } from "next/font/google";

const body = Inter({ subsets: ["latin"], variable: "--body" });
const heading = Space_Grotesk({ subsets: ["latin"], variable: "--heading" });

export const metadata: Metadata = { title: "Orbit" };

function Logo() {
  const colors = ["var(--accent)", "var(--highlight)", "var(--primary)"];
  return (
    <svg width="40" height="40" viewBox="0 0 36 36">
      {colors.map((c, i) => (
        <circle key={c} cx="18" cy="18" r="14" fill="none" stroke={c} strokeWidth="5"
          strokeLinecap="round" strokeDasharray="23 65" transform={`rotate(${i * 120 - 90} 18 18)`} />
      ))}
    </svg>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable}`}>
      <body>
        <main>
          <header><Logo /><span className="brand">orbit</span></header>
          <Providers>
            <WalletBadge />
            {children}
          </Providers>
          <p className="note">Class demo with sample data. No real money or verification.</p>
        </main>
      </body>
    </html>
  );
}