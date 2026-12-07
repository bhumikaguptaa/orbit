import { DEPLOYED } from "@/lib/contracts";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import Providers from "./providers";
import AccountMenu from "@/components/AccountMenu";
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
          <Providers>
            <header>
              <Logo />
              <span className="brand">orbit</span>
              <span className="spacer" />
              <AccountMenu />
            </header>
            {process.env.NEXT_PUBLIC_LOCAL_DEMO === "1" && (
              <p role="status" className="field-error">
                LOCAL DEMO CHAIN on this laptop, not Base Sepolia. Block explorer links will not find these circles or wallets.
              </p>
            )}
            {!DEPLOYED && (
              <p role="alert" className="field-error">The contracts for this version are not deployed yet.</p>
            )}
            {children}
          </Providers>
          <p className="note">Unaudited testnet draft. Test money only. <Link href="/demo">How it works and proof</Link></p>
        </main>
      </body>
    </html>
  );
}