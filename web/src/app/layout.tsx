import type { Metadata, Viewport } from "next";
import { Archivo, DM_Sans, Noto_Sans_Gurmukhi, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/lib/session";
import ServiceWorker from "@/components/ServiceWorker";

const sans = DM_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Archivo({ subsets: ["latin"], weight: ["700", "800", "900"], variable: "--font-display", display: "swap" });
const gurmukhi = Noto_Sans_Gurmukhi({ subsets: ["gurmukhi"], variable: "--font-gurmukhi", display: "swap" });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-devanagari", display: "swap" });

export const metadata: Metadata = {
  title: "Haulkit — Your trucking office, in your pocket",
  description:
    "Snap receipts, send voice notes in Punjabi, Hindi or English. Haulkit handles your books, IFTA and renewals for Alberta owner-operators and small fleets.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Haulkit", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0A4BF0",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${gurmukhi.variable} ${devanagari.variable}`}>
      <body className="font-sans antialiased">
        <SessionProvider>{children}</SessionProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
