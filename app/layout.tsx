import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-client";
import { I18nProvider } from "@/lib/i18n/provider";
import { ToastProvider } from "@/lib/i18n/toast-provider";

export const metadata: Metadata = {
  title: "MAJUJAYAFARM — Smart Farm System",
  description: "Livestock farm management: data, operations, health, inventory, finance and planning.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <I18nProvider>
          <ToastProvider>
            <AuthProvider>{children}</AuthProvider>
          </ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
