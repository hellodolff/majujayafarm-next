"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useDbStatus } from "@/lib/use-db-status";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/field";
import { ErrorBanner, Loading } from "@/components/ui/states";
import { currency, dateLabel, errorMessage, numberLabel } from "@/lib/utils";

interface MetricResult {
  value: number | null;
  status: "ok" | "insufficient_data" | "invalid";
  note?: string;
}
interface Payload {
  metrics: Record<string, MetricResult>;
  sources: Record<string, number>;
  generatedAt: string;
}

const percentKeys = new Set([
  "mortality", "doa", "culling", "depletion", "livability", "dailyMortality",
  "hdp", "hhp", "badEggs", "cv", "uniformity", "margin", "roi",
]);
const moneyKeys = new Set(["hppKg", "hppBird", "hppEgg", "cogs", "grossProfit", "netProfit"]);
const displayKeys = [
  "population", "mortality", "doa", "culling", "depletion", "livability",
  "fcr", "fcrGain", "ip", "feedIntake", "birdDays", "avgWeight", "adg", "cv",
  "hdp", "hhp", "eggMass", "eggWeight", "layerFcr", "badEggs",
  "hppKg", "hppBird", "hppEgg", "cogs", "grossProfit", "netProfit", "margin", "roi", "rc",
];

export function MetricsPanel() {
  const { t, locale } = useI18n();
  const { canEdit } = useAuth();
  const configured = useDbStatus();
  const numberLocale = locale === "id" ? "id-ID" : "en-US";
  const [open, setOpen] = useState(false);
  const [batches, setBatches] = useState<Array<{ id: string; code: string }>>([]);
  const [batchId, setBatchId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (configured !== true || !open) return;
    void apiFetch<Array<{ id: string; code: string }>>("/api/data/batches")
      .then(setBatches)
      .catch(() => setBatches([]));
  }, [configured, open]);

  const load = useCallback(async () => {
    if (configured !== true) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (batchId) params.set("batchId", batchId);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    try {
      setData(await apiFetch<Payload>(`/api/metrics?${params}`));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [configured, batchId, from, to]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  if (configured !== true) return null;

  const visibleKeys = canEdit
    ? displayKeys
    : displayKeys.filter(
        (key) => !moneyKeys.has(key) && !["margin", "roi", "rc"].includes(key),
      );

  function display(key: string, metric: MetricResult) {
    if (metric.value === null) {
      return (
        <span className="text-sm text-amber-700">
          {metric.status === "invalid" ? t("common.invalid") : t("common.insufficientData")}
        </span>
      );
    }
    if (moneyKeys.has(key)) return currency(metric.value, numberLocale);
    if (percentKeys.has(key)) return `${numberLabel(metric.value, numberLocale)}%`;
    return numberLabel(metric.value, numberLocale);
  }

  return (
    <Card
      title={t("metrics.title")}
      action={
        <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)}>
          {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          {open ? t("common.close") : t("common.open")}
        </Button>
      }
    >
      {!open ? (
        <p className="text-xs text-slate-500">{t("metrics.definition")}</p>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            <div>
              <Label>{t("fields.batch")}</Label>
              <Select value={batchId} onChange={(event) => setBatchId(event.target.value)}>
                <option value="">{t("common.all")}</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>{batch.code}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{t("common.from")}</Label>
              <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </div>
            <div>
              <Label>{t("common.to")}</Label>
              <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </div>
            <div className="flex items-end">
              <Button variant="secondary" onClick={() => void load()} disabled={loading}>
                {t("common.apply")}
              </Button>
            </div>
          </div>

          {error && <ErrorBanner message={error} />}
          {loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              <p className="mb-3 text-xs text-slate-500">
                {t("metrics.definition")}
                {data.generatedAt ? ` · ${t("metrics.asOf")} ${dateLabel(data.generatedAt, locale)}` : ""}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {visibleKeys.map((key) => {
                  const metric = data.metrics[key];
                  if (!metric) return null;
                  return (
                    <div
                      key={key}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <p className="text-xs text-slate-500">{t(`metrics.${key}`)}</p>
                      <p className="mt-1 text-sm font-semibold">{display(key, metric)}</p>
                      <div className="mt-1">
                        <Badge tone={metric.status === "ok" ? "green" : metric.status === "invalid" ? "red" : "amber"}>
                          {metric.status === "ok"
                            ? t("common.ok")
                            : metric.status === "invalid"
                              ? t("common.invalid")
                              : t("common.insufficientData")}
                        </Badge>
                      </div>
                      {metric.note && <p className="mt-1 text-[10px] text-slate-400">{metric.note}</p>}
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}
