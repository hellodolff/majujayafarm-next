"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Loading, SetupNotice } from "@/components/ui/states";
import { useAuth } from "@/lib/auth-client";
import { useDbStatus } from "@/lib/use-db-status";

const businessPaths = ["/finance", "/planning", "/report"];

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const dbConfigured = useDbStatus();
  const router = useRouter();
  const pathname = usePathname();
  const blocked =
    user?.role === "viewer" &&
    businessPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (blocked) router.replace("/dashboard");
  }, [loading, user, blocked, router]);

  if (loading || dbConfigured === null || !user || blocked) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loading />
      </div>
    );
  }

  return <AppShell>{!dbConfigured && <SetupNotice />}{children}</AppShell>;
}
