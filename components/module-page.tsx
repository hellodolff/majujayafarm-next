"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { resourceTabs } from "@/lib/config/resources";
import { TabBar } from "@/components/ui/tab-bar";
import { ResourceManager } from "@/components/crud/resource-manager";

export function ModulePage({
  moduleKey,
  titleKey,
}: {
  moduleKey: string;
  titleKey: string;
}) {
  const { t } = useI18n();
  const tabs = resourceTabs[moduleKey] ?? [];
  const [active, setActive] = useState(tabs[0]?.key ?? "");

  return (
    <>
      <header className="mb-5">
        <h1 className="text-xl font-semibold">{t(titleKey)}</h1>
      </header>
      <TabBar tabs={tabs} active={active} onChange={setActive} />
      {active && <ResourceManager resourceKey={active} />}
    </>
  );
}
