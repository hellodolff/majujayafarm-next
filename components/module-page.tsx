"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { resourceTabs } from "@/lib/config/resources";
import { TabBar } from "@/components/ui/tab-bar";
import { ResourceManager } from "@/components/crud/resource-manager";
import { FeedStockOverview } from "@/components/feed/feed-stock-overview";
import { FeedPurchaseManager } from "@/components/feed/feed-purchase-manager";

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
      <header className="mb-3">
        <h1 className="text-lg font-semibold sm:text-xl">{t(titleKey)}</h1>
      </header>
      <TabBar tabs={tabs} active={active} onChange={setActive} />
      {active === "harvest_sales" ? (
        <ResourceManager key="harvests" resourceKey="harvests" />
      ) : active === "feed_stock" ? (
        <FeedStockOverview />
      ) : active === "feed_purchases" ? (
        <FeedPurchaseManager />
      ) : (
        active && <ResourceManager key={active} resourceKey={active} />
      )}
    </>
  );
}
