"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Loading, SetupNotice } from "@/components/ui/states";
import { useAuth } from "@/lib/auth-client";
import { useDbStatus } from "@/lib/use-db-status";

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const dbConfigured = useDbStatus();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || dbConfigured === null || !user) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loading />
      </div>
    );
  }

  return <AppShell>{!dbConfigured && <SetupNotice />}{children}</AppShell>;
}
