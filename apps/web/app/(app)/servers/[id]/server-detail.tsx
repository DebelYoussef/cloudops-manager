"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/page-header";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";

type ServerStatus = "ONLINE" | "OFFLINE" | "MAINTENANCE";
type RangeHours = 1 | 4 | 24;

type ApplicationSummary = {
  id: string;
  name: string;
  version: string;
  status: "RUNNING" | "STOPPED" | "FAILED";
};

type ServerDetailData = {
  id: string;
  name: string;
  provider: string;
  region: string;
  cpuCores: number;
  ramGb: number;
  storageGb: number;
  ipAddress: string;
  status: ServerStatus;
  createdAt: string;
  environment: {
    id: string;
    name: string;
    projectId: string;
  };
  applications?: ApplicationSummary[];
};

type Availability = {
  serverId: string;
  status: ServerStatus;
  windowHours: number;
  availabilityPercent: number;
  lastMetricAt: string | null;
};

type MetricPoint = {
  id: string;
  cpuUsage: number;
  ramUsage: number;
  timestamp: string;
};

const REFRESH_INTERVAL_MS = 30_000;
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

const statusStyles: Record<ServerStatus, string> = {
  ONLINE: "bg-green-100 text-green-700",
  OFFLINE: "bg-red-100 text-red-700",
  MAINTENANCE: "bg-yellow-100 text-yellow-700",
};

function uniqueChronologicalMetrics(points: MetricPoint[]) {
  const uniquePoints = new Map<string, MetricPoint>();
  for (const point of points) uniquePoints.set(point.id, point);

  return [...uniquePoints.values()].sort(
    (first, second) =>
      new Date(first.timestamp).getTime() -
      new Date(second.timestamp).getTime(),
  );
}

function metricEndpoint(
  serverId: string,
  from: Date,
  to: Date,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
    limit: "1000",
  });

  return apiFetch<MetricPoint[]>(
    `/servers/${encodeURIComponent(serverId)}/metrics?${query.toString()}`,
    { signal },
  );
}

function rangeLabel(hours: RangeHours) {
  return `${hours}h`;
}

function MetricChart({
  title,
  dataKey,
  color,
  points,
  range,
}: {
  title: string;
  dataKey: "cpuUsage" | "ramUsage";
  color: string;
  points: MetricPoint[];
  range: RangeHours;
}) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-semibold">{title} history</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Usage percentage over the last {rangeLabel(range)}
      </p>
      <div className="mt-4 h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis
              dataKey="timestamp"
              tickFormatter={(value: string) =>
                new Date(value).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              }
              minTickGap={32}
              tick={{ fontSize: 12 }}
              className="fill-muted-foreground"
            />
            <YAxis
              domain={[0, 100]}
              unit="%"
              width={48}
              tick={{ fontSize: 12 }}
              className="fill-muted-foreground"
            />
            <Tooltip
              labelFormatter={(value) => new Date(String(value)).toLocaleString()}
              formatter={(value) => [`${Number(value).toFixed(1)}%`, title]}
              contentStyle={{
                borderRadius: "0.75rem",
                borderColor: "var(--border)",
                backgroundColor: "var(--card)",
                color: "var(--card-foreground)",
              }}
            />
            <Line
              type="monotone"
              dataKey={dataKey}
              stroke={color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export default function ServerDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, loading: roleLoading, error: roleError } = useCurrentUser();
  const userId = user?.id;
  const isViewer = user?.role === "VIEWER";

  const [server, setServer] = useState<ServerDetailData | null>(null);
  const [serverLoading, setServerLoading] = useState(true);
  const [serverError, setServerError] = useState("");
  const [serverReload, setServerReload] = useState(0);

  const [availability, setAvailability] = useState<Availability | null>(null);
  const availabilityRef = useRef<Availability | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [availabilityReload, setAvailabilityReload] = useState(0);

  const [range, setRange] = useState<RangeHours>(24);
  const [metrics, setMetrics] = useState<MetricPoint[]>([]);
  const [loadedRange, setLoadedRange] = useState<RangeHours | null>(null);
  const metricsRef = useRef<MetricPoint[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState("");
  const [metricsReload, setMetricsReload] = useState(0);

  useEffect(() => {
    if (roleLoading || !userId) return;

    let active = true;
    const controller = new AbortController();

    async function loadServer() {
      setServerLoading(true);
      setServerError("");

      try {
        const result = await apiFetch<ServerDetailData>(
          `/servers/${encodeURIComponent(id)}`,
          { signal: controller.signal },
        );
        if (active) setServer(result);
      } catch (error) {
        if (active) {
          setServerError(
            error instanceof Error ? error.message : "Unable to load server details.",
          );
        }
      } finally {
        if (active) setServerLoading(false);
      }
    }

    void loadServer();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, roleLoading, serverReload, userId]);

  useEffect(() => {
    if (roleLoading || !userId) return;

    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    async function refreshAvailability() {
      setAvailabilityLoading((loading) => availabilityRef.current === null || loading);
      setAvailabilityError("");

      try {
        const result = await apiFetch<Availability>(
          `/servers/${encodeURIComponent(id)}/availability`,
          { signal: controller.signal },
        );
        if (active) {
          availabilityRef.current = result;
          setAvailability(result);
        }
      } catch (error) {
        if (active) {
          setAvailabilityError(
            error instanceof Error
              ? error.message
              : "Unable to load server availability.",
          );
        }
      } finally {
        if (active) {
          setAvailabilityLoading(false);
          timeout = setTimeout(
            () => void refreshAvailability(),
            REFRESH_INTERVAL_MS,
          );
        }
      }
    }

    void refreshAvailability();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [availabilityReload, id, roleLoading, userId]);

  useEffect(() => {
    if (roleLoading || !userId) return;

    let active = true;
    let hasLoaded = false;
    let timeout: ReturnType<typeof setTimeout>;
    const controller = new AbortController();

    async function refreshMetrics() {
      if (!hasLoaded) setMetricsLoading(true);
      if (!hasLoaded) setMetricsError("");

      try {
        const now = new Date();
        const rangeStart = new Date(now.getTime() - range * 60 * 60 * 1000);
        let newPoints: MetricPoint[] = [];

        if (range === 24 && !hasLoaded) {
          for (let windowIndex = 0; windowIndex < 6; windowIndex += 1) {
            const windowStart = new Date(
              rangeStart.getTime() +
                windowIndex * FOUR_HOURS_MS +
                (windowIndex === 0 ? 0 : 1),
            );
            const windowEnd = new Date(
              Math.min(
                rangeStart.getTime() + (windowIndex + 1) * FOUR_HOURS_MS,
                now.getTime(),
              ),
            );
            const windowPoints = await metricEndpoint(
              id,
              windowStart,
              windowEnd,
              controller.signal,
            );
            newPoints = newPoints.concat(windowPoints);
          }
        } else {
          const refreshStart =
            range === 24 && hasLoaded
              ? new Date(now.getTime() - FOUR_HOURS_MS)
              : rangeStart;
          newPoints = await metricEndpoint(
            id,
            refreshStart,
            now,
            controller.signal,
          );
        }

        if (!active) return;

        const mergedPoints =
          range === 24 && hasLoaded
            ? metricsRef.current.concat(newPoints)
            : newPoints;
        const cutoff = now.getTime() - range * 60 * 60 * 1000;
        const visiblePoints = uniqueChronologicalMetrics(mergedPoints).filter(
          (point) => {
            const timestamp = new Date(point.timestamp).getTime();
            return timestamp >= cutoff && timestamp <= now.getTime();
          },
        );

        metricsRef.current = visiblePoints;
        setMetrics(visiblePoints);
        setLoadedRange(range);
        setMetricsError("");
        hasLoaded = true;
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setMetricsError(
            error instanceof Error
              ? error.message
              : "Unable to load metric history.",
          );
        }
      } finally {
        if (active) {
          setMetricsLoading(false);
          timeout = setTimeout(
            () => void refreshMetrics(),
            REFRESH_INTERVAL_MS,
          );
        }
      }
    }

    metricsRef.current = [];
    void refreshMetrics();

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [id, metricsReload, range, roleLoading, userId]);

  if (roleLoading) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Verifying your account...
      </p>
    );
  }

  if (!user) {
    return (
      <div className="space-y-4">
        <PageHeader title="Server details" />
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Unable to verify your role: {roleError || "Your user profile is unavailable."}
        </p>
        <Link href="/servers" className="text-sm text-primary hover:underline">
          Back to servers
        </Link>
      </div>
    );
  }

  const currentRangeMetrics = loadedRange === range ? metrics : [];
  const latestMetric = currentRangeMetrics[currentRangeMetrics.length - 1];

  return (
    <div className="space-y-6">
      <Link href="/servers" className="text-sm text-primary hover:underline">
        &larr; Back to servers
      </Link>

      {roleError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          Unable to refresh your account profile: {roleError}
        </p>
      )}

      <PageHeader
        title={server?.name ?? "Server details"}
        description="Server configuration, availability, and resource history."
      />

      {serverLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading server details...
        </p>
      ) : serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
        >
          <p>{serverError}</p>
          <button
            type="button"
            onClick={() => setServerReload((previous) => previous + 1)}
            className="mt-3 rounded-lg border border-red-300 px-3 py-1.5 font-medium hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      ) : server ? (
        <>
          <section aria-label="Server details" className="rounded-xl border bg-card p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">{server.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {server.provider} · {server.region} · {server.ipAddress}
                </p>
              </div>
              <span
                className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[server.status]}`}
              >
                {server.status}
              </span>
            </div>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-sm text-muted-foreground">CPU cores</dt>
                <dd className="mt-1 font-medium">{server.cpuCores}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">RAM</dt>
                <dd className="mt-1 font-medium">{server.ramGb} GB</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Storage</dt>
                <dd className="mt-1 font-medium">{server.storageGb} GB</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Environment</dt>
                <dd className="mt-1 font-medium">{server.environment.name}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Server ID</dt>
                <dd className="mt-1 break-all font-mono text-xs">{server.id}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Created</dt>
                <dd className="mt-1 font-medium">
                  {new Date(server.createdAt).toLocaleString()}
                </dd>
              </div>
            </dl>
          </section>

          {!isViewer && (
            <section className="rounded-xl border bg-card p-5">
              <h2 className="font-semibold">Associated applications</h2>
              {!server.applications?.length ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  No applications are associated with this server.
                </p>
              ) : (
                <ul className="mt-3 divide-y">
                  {server.applications.map((application) => (
                    <li
                      key={application.id}
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="font-medium">{application.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {application.version} · {application.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">24-hour availability</p>
          {availabilityLoading && !availability ? (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              Loading availability...
            </p>
          ) : availabilityError && !availability ? (
            <div role="alert" className="mt-2 text-sm text-red-600">
              <p>{availabilityError}</p>
              <button
                type="button"
                onClick={() =>
                  setAvailabilityReload((previous) => previous + 1)
                }
                className="mt-2 font-medium underline"
              >
                Retry
              </button>
            </div>
          ) : availability ? (
            <>
              <p className="mt-2 text-3xl font-bold">
                {availability.availabilityPercent.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {availability.lastMetricAt
                  ? `Last metric ${new Date(availability.lastMetricAt).toLocaleString()}`
                  : "No metric samples recorded in the last 24 hours."}
              </p>
              {availabilityError && (
                <p role="alert" className="mt-2 text-xs text-red-600">
                  Refresh failed: {availabilityError}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Availability is not available.
            </p>
          )}
        </div>

        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Latest resource samples</p>
          {metricsLoading && !latestMetric ? (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              Loading current metrics...
            </p>
          ) : latestMetric ? (
            <div className="mt-2 flex gap-8">
              <p className="text-2xl font-bold">
                {latestMetric.cpuUsage.toFixed(1)}%
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  CPU
                </span>
              </p>
              <p className="text-2xl font-bold">
                {latestMetric.ramUsage.toFixed(1)}%
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  RAM
                </span>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No metric samples are available.
            </p>
          )}
        </div>
      </section>

      <section aria-label="Resource history" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Resource history</h2>
            <p className="text-sm text-muted-foreground">
              Metrics refresh automatically every 30 seconds.
            </p>
          </div>
          <div
            role="group"
            aria-label="Metric history range"
            className="inline-flex w-fit rounded-lg border p-1"
          >
            {([1, 4, 24] as const).map((hours) => (
              <button
                key={hours}
                type="button"
                aria-pressed={range === hours}
                onClick={() => setRange(hours)}
                className={`rounded-md px-3 py-1.5 text-sm ${
                  range === hours
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {rangeLabel(hours)}
              </button>
            ))}
          </div>
        </div>

        {metricsError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            <p>{metricsError}</p>
            <button
              type="button"
              onClick={() => setMetricsReload((previous) => previous + 1)}
              className="mt-2 font-medium underline"
            >
              Retry
            </button>
          </div>
        )}

        {metricsLoading && loadedRange !== range ? (
          <p role="status" className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            Loading metric history...
          </p>
        ) : loadedRange !== range ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            Metric history is unavailable for this period.
          </p>
        ) : currentRangeMetrics.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            No metric samples are available for this period.
          </p>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            <MetricChart
              title="CPU"
              dataKey="cpuUsage"
              color="#2563eb"
              points={currentRangeMetrics}
              range={range}
            />
            <MetricChart
              title="RAM"
              dataKey="ramUsage"
              color="#059669"
              points={currentRangeMetrics}
              range={range}
            />
          </div>
        )}
      </section>
    </div>
  );
}
