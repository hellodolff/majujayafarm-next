import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-client";
import { I18nProvider } from "@/lib/i18n/provider";
import { ThemeProvider } from "@/lib/theme";
import { ToastProvider } from "@/lib/i18n/toast-provider";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";

export const metadata: Metadata = {
  title: "MAJUJAYAFARM — Smart Farm System",
  description: "Livestock farm management: data, operations, health, inventory, finance and planning.",
  applicationName: "MAJUJAYAFARM",
  appleWebApp: {
    capable: true,
    title: "MAJUJAYAFARM",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/majujayafarm.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/majujayafarm-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/majujayafarm.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#080f1d" },
  ],
};

const themeScript = `(function(){try{var k='majujayafarm.theme';var t=localStorage.getItem(k);if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}var r=document.documentElement;r.classList.toggle('dark',t==='dark');r.style.colorScheme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <RegisterServiceWorker />
        <ThemeProvider>
          <I18nProvider>
            <ToastProvider>
              <AuthProvider>{children}</AuthProvider>
            </ToastProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
