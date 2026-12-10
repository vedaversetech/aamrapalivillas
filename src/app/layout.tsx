import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { SOCIETY } from "@/lib/config";

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans-var",
  subsets: ["latin"],
  display: "swap",
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono-var",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SOCIETY.url),
  title: {
    default: `${SOCIETY.legalName} · Maintenance Portal`,
    template: `%s · ${SOCIETY.name}`,
  },
  description:
    "Pay, record and track monthly maintenance for Aamrapali Resi-Com Villa Owners Co Op Housing Services Society Ltd. Receipts, dues, festival drives and society updates in one place.",
  applicationName: SOCIETY.name,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicons/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/favicons/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/favicons/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "Aamrapali",
    statusBarStyle: "default",
  },
  openGraph: {
    title: `${SOCIETY.legalName} · Maintenance Portal`,
    description: "Monthly maintenance payments, receipts and society collections for Aamrapali villa owners.",
    url: SOCIETY.url,
    siteName: SOCIETY.legalName,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#07120d" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const themeScript = `(function(){try{var m=localStorage.getItem('amrapali.theme')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',d?'dark':'light');document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      {/* Grammarly and similar extensions inject attributes onto <body> before React
          hydrates (data-gr-ext-installed, data-new-gr-c-s-check-loaded) — suppress
          the false-positive mismatch instead of failing hydration. */}
      <body className={`${sans.variable} ${mono.variable} antialiased`} suppressHydrationWarning>
        <ThemeProvider>
          {children}
          <Toaster
            position="top-center"
            toastOptions={{
              style: {
                background: "var(--surface)",
                color: "var(--ink)",
                border: "1px solid var(--border)",
                borderRadius: "14px",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
