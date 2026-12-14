import type { Metadata } from "next";
import { Hanken_Grotesk, Newsreader, Vollkorn } from "next/font/google";
import "@/styles/app.css";

const display = Vollkorn({ subsets: ["latin"], weight: ["600"], variable: "--nf-display", display: "swap" });
const body = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500"], variable: "--nf-body", display: "swap" });
const outlier = Newsreader({ subsets: ["latin"], weight: ["400"], variable: "--nf-outlier", display: "swap" });

export const metadata: Metadata = {
  title: "C+R, dos años",
  description: "Dos años a tu lado.",
  robots: { index: false, follow: false },
};


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} ${outlier.variable}`}>
      <body>{children}</body>
    </html>
  );
}
