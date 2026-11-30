"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "./api";

export function useDbStatus(): boolean | null {
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    void apiFetch<{ configured: boolean }>("/api/health")
      .then((result) => setConfigured(result.configured))
      .catch(() => setConfigured(false));
  }, []);

  return configured;
}
