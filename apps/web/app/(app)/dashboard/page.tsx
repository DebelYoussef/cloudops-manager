"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AppWindow,
  FolderKanban,
  Server as ServerIcon,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";

type ProjectStatus = "ACTIVE" | "ARCHIVED";
type ServerStatus = "ONLINE" | "OFFLINE" | "MAINTENANCE";
type IncidentStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

type Project = {
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: string;
};

type Server = {
  id: string;
  name: string;
  status: ServerStatus;
  environment: {
    projectId: string;
  };
};

type Incident = {
  id: string;
  message: string;
  severity: Severity;
  status: IncidentStatus;
  openedAt: string;
  serverId: string;
};

type Availability = {
  serverId: string;
  status: ServerStatus;
  windowHours: number;
  availabilityPercent: number;
  lastMetricAt: string | null;
};

type AvailabilityEntry =
  | { value: Availability; error?: never }
  | { value?: never; error: string };

type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

type CountPoint = {
  label: string;
  count: number;
  color: string;
};

const PAGE_LIMIT = 100;
const AVAILABILITY_BATCH_SIZE = 8;

const SERVER_STATUSES: ServerStatus[] = [
  "ONLINE",
  "OFFLINE",
  "MAINTENANCE",
];
const SEVERITIES: Severity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

const incidentStatusStyles: Record<IncidentStatus, string> = {
  OPEN: "bg-red-100 text-red-700",
  ACKNOWLEDGED: "bg-yellow-100 text-yellow-800",
  RESOLVED: "bg-green-100 text-green-700",
};

const severityStyles: Record<Severity, string> = {
  LOW: "bg-slate-100 text-slate-700",
  MEDIUM: "bg-blue-100 text-blue-700",
  HIGH: "bg-orange-100 text-orange-700",
  CRITICAL: "bg-red-100 text-red-700",
};

const serverStatusColors: Record<ServerStatus, string> = {
  ONLINE: "#16a34a",
  OFFLINE: "#dc2626",
  MAINTENANCE: "#ca8a04",
};

const severityColors: Record<Severity, string> = {
  LOW: "#64748b",
  MEDIUM: "#2563eb",
  HIGH: "#ea580c",
  CRITICAL: "#dc2626",
};

async function fetchAllPages<T extends { id: string }>(
  endpoint: string,
  signal: AbortSignal,
): Promise<PaginatedResponse<T>> {
  const firstPage = await apiFetch<PaginatedResponse<T>>(
    `${endpoint}?page=1&limit=${PAGE_LIMIT}`,
    { signal },
  );
  const pageCount = Math.ceil(firstPage.total / PAGE_LIMIT);
  const rows = [...firstPage.data];

  for (let firstPageInBatch = 2; firstPageInBatch <= pageCount; firstPageInBatch += 8) {
    const pageNumbers = Array.from(
      {
        length: Math.min(8, pageCount - firstPageInBatch + 1),
      },
      (_, index) => firstPageInBatch + index,
    );
    const pages = await Promise.all(
      pageNumbers.map((page) =>
        apiFetch<PaginatedResponse<T>>(
          `${endpoint}?page=${page}&limit=${PAGE_LIMIT}`,
          { signal },
        ),
      ),
    );
    rows.push(...pages.flatMap((page) => page.data));
  }

  const uniqueRows = new Map(rows.map((row) => [row.id, row]));
  return {
    data: [...uniqueRows.values()],
    total: firstPage.total,
    page: firstPage.page,
    limit: firstPage.limit,
  };
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <p className="flex h-64 items-center justify-center rounded-lg bg-muted/30 p-5 text-center text-sm text-muted-foreground">
      {message}
    </p>
  );
}

export default function DashboardPage() {
  const { user, loading: roleLoading, error: roleError } = useCurrentUser();
  const userId = user?.id;

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectTotal, setProjectTotal] = useState<number | null>(null);
  const [servers, setServers] = useState<Server[]>([]);
  const [serverTotal, setServerTotal] = useState<number | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardLoaded, setDashboardLoaded] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardReload, setDashboardReload] = useState(0);

  const [applicationCount, setApplicationCount] = useState<number | null>(null);
  const [applicationLoading, setApplicationLoading] = useState(true);
  const [applicationError, setApplicationError] = useState("");

  const [projectFilter, setProjectFilter] = useState("");
  const [incidentStatusFilter, setIncidentStatusFilter] = useState<
    IncidentStatus | ""
  >("");

  const [availabilityByServer, setAvailabilityByServer] = useState<
    Record<string, AvailabilityEntry>
  >({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");

  useEffect(() => {
    if (roleLoading || !userId) return;

    let active = true;
    const controller = new AbortController();

    async function loadDashboard() {
      setDashboardLoading(true);
      setDashboardError("");

      try {
        const [projectResponse, serverResponse, incidentResponse] =
          await Promise.all([
            fetchAllPages<Project>("/projects", controller.signal),
            fetchAllPages<Server>("/servers", controller.signal),
            fetchAllPages<Incident>("/incidents", controller.signal),
          ]);

        if (!active) return;
        setProjects(projectResponse.data);
        setProjectTotal(projectResponse.total);
        setServers(serverResponse.data);
        setServerTotal(serverResponse.total);
        setIncidents(incidentResponse.data);
        setDashboardLoaded(true);
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setDashboardError(
            error instanceof Error
              ? error.message
              : "Unable to load dashboard data.",
          );
        }
      } finally {
        if (active) setDashboardLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
      controller.abort();
    };
  }, [dashboardReload, roleLoading, userId]);

  useEffect(() => {
    if (roleLoading || !userId) return;

    let active = true;
    const controller = new AbortController();

    async function loadApplicationCount() {
      setApplicationLoading(true);
      setApplicationError("");

      try {
        const response = await apiFetch<PaginatedResponse<unknown>>(
          "/applications?page=1&limit=1",
          { signal: controller.signal },
        );
        if (active) setApplicationCount(response.total);
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setApplicationError(
            error instanceof Error
              ? error.message
              : "Unable to load the application count.",
          );
        }
      } finally {
        if (active) setApplicationLoading(false);
      }
    }

    void loadApplicationCount();
    return () => {
      active = false;
      controller.abort();
    };
  }, [dashboardReload, roleLoading, userId]);

  const selectedServers = useMemo(
    () =>
      projectFilter
        ? servers.filter(
            (server) => server.environment.projectId === projectFilter,
          )
        : servers,
    [projectFilter, servers],
  );

  const projectServerIds = useMemo(
    () => new Set(selectedServers.map((server) => server.id)),
    [selectedServers],
  );

  const projectIncidents = useMemo(
    () => incidents.filter((incident) => projectServerIds.has(incident.serverId)),
    [incidents, projectServerIds],
  );

  const filteredIncidents = useMemo(
    () =>
      incidentStatusFilter
        ? projectIncidents.filter(
            (incident) => incident.status === incidentStatusFilter,
          )
        : projectIncidents,
    [incidentStatusFilter, projectIncidents],
  );

  const openIncidentCount = useMemo(
    () =>
      projectIncidents.filter((incident) => incident.status === "OPEN").length,
    [projectIncidents],
  );

  const serverStatusCounts = useMemo<CountPoint[]>(
    () =>
      SERVER_STATUSES.map((status) => ({
        label: status,
        count: selectedServers.filter((server) => server.status === status)
          .length,
        color: serverStatusColors[status],
      })),
    [selectedServers],
  );

  const severityCounts = useMemo<CountPoint[]>(
    () =>
      SEVERITIES.map((severity) => ({
        label: severity,
        count: filteredIncidents.filter(
          (incident) => incident.severity === severity,
        ).length,
        color: severityColors[severity],
      })),
    [filteredIncidents],
  );

  const recentIncidents = useMemo(
    () =>
      [...filteredIncidents]
        .sort(
          (first, second) =>
            new Date(second.openedAt).getTime() -
            new Date(first.openedAt).getTime(),
        )
        .slice(0, 5),
    [filteredIncidents],
  );

  const serverNames = useMemo(
    () => new Map(servers.map((server) => [server.id, server.name])),
    [servers],
  );

  useEffect(() => {
    if (roleLoading || !userId || !dashboardLoaded) return;

    let active = true;
    const controller = new AbortController();

    async function loadAvailability() {
      setAvailabilityLoading(true);
      setAvailabilityError("");
      setAvailabilityByServer({});

      try {
        for (
          let startIndex = 0;
          startIndex < selectedServers.length;
          startIndex += AVAILABILITY_BATCH_SIZE
        ) {
          const batch = selectedServers.slice(
            startIndex,
            startIndex + AVAILABILITY_BATCH_SIZE,
          );
          const results = await Promise.allSettled(
            batch.map((server) =>
              apiFetch<Availability>(
                `/servers/${encodeURIComponent(server.id)}/availability`,
                { signal: controller.signal },
              ),
            ),
          );

          if (!active) return;

          const batchEntries: Record<string, AvailabilityEntry> = {};
          results.forEach((result, index) => {
            const serverId = batch[index].id;
            batchEntries[serverId] =
              result.status === "fulfilled"
                ? { value: result.value }
                : {
                    error:
                      result.reason instanceof Error
                        ? result.reason.message
                        : "Unable to load availability.",
                  };
          });
          setAvailabilityByServer((previous) => ({
            ...previous,
            ...batchEntries,
          }));
        }
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setAvailabilityError(
            error instanceof Error
              ? error.message
              : "Unable to load server availability.",
          );
        }
      } finally {
        if (active) setAvailabilityLoading(false);
      }
    }

    void loadAvailability();
    return () => {
      active = false;
      controller.abort();
    };
  }, [dashboardLoaded, roleLoading, selectedServers, userId]);

  if (roleLoading) {
    return (
      <main className="space-y-6">
        <h1 className="text-3xl font-bold">Infrastructure Dashboard</h1>
        <p role="status" className="text-sm text-muted-foreground">
          Verifying your account...
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="space-y-4">
        <h1 className="text-3xl font-bold">Infrastructure Dashboard</h1>
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          Unable to verify your access:{" "}
          {roleError || "Your user profile is unavailable."}
        </p>
      </main>
    );
  }

  const globalCards = [
    {
      title: "Total projects",
      total: projectTotal,
      href: "/projects",
      Icon: FolderKanban,
      loading: dashboardLoading,
    },
    {
      title: "Total servers",
      total: serverTotal,
      href: "/servers",
      Icon: ServerIcon,
      loading: dashboardLoading,
    },
    {
      title: "Total applications",
      total: applicationCount,
      href: "/applications",
      Icon: AppWindow,
      loading: applicationLoading,
    },
  ];

  const dataUnavailable = dashboardError && !dashboardLoaded;

  return (
    <main className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Infrastructure Dashboard</h1>
          <p className="mt-2 text-gray-500">
            Overview of your cloud infrastructure.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDashboardReload((previous) => previous + 1)}
          disabled={dashboardLoading || applicationLoading}
          className="w-fit rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {dashboardError && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {dashboardLoaded
            ? `Dashboard refresh failed; showing the last loaded data. ${dashboardError}`
            : dashboardError}
        </p>
      )}
      {applicationError && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {applicationError}
        </p>
      )}

      <section
        aria-label="Infrastructure totals"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {globalCards.map(({ title, total, href, Icon, loading }) => (
          <Link
            key={title}
            href={href}
            className="rounded-xl border bg-card p-5 transition-colors hover:bg-muted/30"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{title}</p>
                <p className="mt-2 text-3xl font-bold">
                  {loading
                    ? "Loading..."
                    : total === null
                      ? "Unavailable"
                      : total}
                </p>
              </div>
              <Icon className="text-primary" size={28} aria-hidden="true" />
            </div>
          </Link>
        ))}
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Dashboard filters</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Project
            <select
              value={projectFilter}
              onChange={(event) => setProjectFilter(event.target.value)}
              disabled={!dashboardLoaded}
              className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal disabled:opacity-50"
            >
              <option value="">All projects</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Incident status
            <select
              value={incidentStatusFilter}
              onChange={(event) =>
                setIncidentStatusFilter(
                  event.target.value as IncidentStatus | "",
                )
              }
              disabled={!dashboardLoaded}
              className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal disabled:opacity-50"
            >
              <option value="">All incident statuses</option>
              <option value="OPEN">Open</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </label>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Project affects server status, availability, incident severity,
          open-incident count, and recent incidents. Incident status affects
          only the severity chart and recent incidents; the open-incident count
          always counts OPEN incidents. Server widgets are not affected by
          incident status. Global totals and recent projects remain unfiltered.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Open incidents</p>
          <p className="mt-2 text-3xl font-bold">
            {dashboardLoading
              ? "Loading..."
              : dataUnavailable
                ? "Unavailable"
                : openIncidentCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {projectFilter
              ? "OPEN incidents in the selected project"
              : "OPEN incidents across your accessible projects"}
          </p>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Server status</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Servers {projectFilter ? "in the selected project" : "across projects"}
          </p>
          {dashboardLoading ? (
            <p role="status" className="mt-5 text-sm text-muted-foreground">
              Loading server status...
            </p>
          ) : dataUnavailable ? (
            <ChartEmptyState message="Server status is unavailable." />
          ) : selectedServers.length === 0 ? (
            <ChartEmptyState message="No servers match the selected project." />
          ) : (
            <div className="mt-4 h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={serverStatusCounts}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} width={36} tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value) => [Number(value), "Servers"]}
                  />
                  <Bar dataKey="count" name="Servers" radius={[4, 4, 0, 0]}>
                    {serverStatusCounts.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        <article className="rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Incidents by severity</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {incidentStatusFilter
              ? `Incidents with ${incidentStatusFilter.toLowerCase()} status`
              : "All incident statuses"}
            {projectFilter ? " in the selected project" : ""}
          </p>
          {dashboardLoading ? (
            <p role="status" className="mt-5 text-sm text-muted-foreground">
              Loading incident totals...
            </p>
          ) : dataUnavailable ? (
            <ChartEmptyState message="Incident severity totals are unavailable." />
          ) : filteredIncidents.length === 0 ? (
            <ChartEmptyState message="No incidents match the selected filters." />
          ) : (
            <div className="mt-4 h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={severityCounts}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} width={36} tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value) => [Number(value), "Incidents"]}
                  />
                  <Bar dataKey="count" name="Incidents" radius={[4, 4, 0, 0]}>
                    {severityCounts.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b p-5">
            <h2 className="font-semibold">Recent incidents</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Latest incidents matching the project and incident-status filters.
            </p>
          </div>
          {dashboardLoading ? (
            <p role="status" className="p-5 text-sm text-muted-foreground">
              Loading recent incidents...
            </p>
          ) : dataUnavailable ? (
            <p className="p-5 text-sm text-muted-foreground">
              Recent incidents are unavailable.
            </p>
          ) : recentIncidents.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">
              No incidents match the selected filters.
            </p>
          ) : (
            <ul className="divide-y">
              {recentIncidents.map((incident) => (
                <li key={incident.id} className="space-y-2 p-4">
                  <p className="break-words text-sm font-medium">
                    {incident.message}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {serverNames.get(incident.serverId) ?? incident.serverId}
                      {" · "}
                      {formatDate(incident.openedAt)}
                    </p>
                    <div className="flex gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${severityStyles[incident.severity]}`}
                      >
                        {incident.severity}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${incidentStatusStyles[incident.status]}`}
                      >
                        {incident.status}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b p-5">
            <h2 className="font-semibold">24-hour availability by server</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Based on the monitoring API availability for each server.
            </p>
          </div>
          {dashboardLoading ? (
            <p role="status" className="p-5 text-sm text-muted-foreground">
              Loading servers...
            </p>
          ) : dataUnavailable ? (
            <p className="p-5 text-sm text-muted-foreground">
              Server availability is unavailable.
            </p>
          ) : selectedServers.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">
              No servers match the selected project.
            </p>
          ) : (
            <>
              {availabilityError && (
                <p
                  role="alert"
                  className="border-b border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {availabilityError}
                </p>
              )}
              <ul className="divide-y">
                {selectedServers.map((server) => {
                  const entry = availabilityByServer[server.id];
                  return (
                    <li
                      key={server.id}
                      className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/servers/${server.id}`}
                          className="truncate font-medium text-primary hover:underline"
                        >
                          {server.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {entry?.value?.lastMetricAt
                            ? `Last metric ${formatDate(entry.value.lastMetricAt)}`
                            : ""}
                        </p>
                      </div>
                      {entry?.value ? (
                        <span className="text-lg font-semibold">
                          {entry.value.availabilityPercent.toFixed(1)}%
                        </span>
                      ) : entry?.error ? (
                        <span role="alert" className="text-sm text-red-600">
                          {entry.error}
                        </span>
                      ) : availabilityLoading ? (
                        <span
                          role="status"
                          className="text-sm text-muted-foreground"
                        >
                          Loading...
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          Availability not loaded.
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {availabilityLoading && selectedServers.length > 0 && (
            <p className="border-t p-3 text-xs text-muted-foreground">
              Loading availability for servers...
            </p>
          )}
        </article>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b p-5">
          <h2 className="font-semibold">Recent projects</h2>
        </div>

        {dashboardLoading ? (
          <p role="status" className="p-5 text-sm text-muted-foreground">
            Loading recent projects...
          </p>
        ) : dataUnavailable ? (
          <p className="p-5 text-sm text-muted-foreground">
            Recent projects are unavailable.
          </p>
        ) : projects.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No projects found.</p>
        ) : (
          <ul className="divide-y">
            {projects.slice(0, 5).map((project) => (
              <li
                key={project.id}
                className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium">{project.name}</span>
                <span className="text-sm text-muted-foreground">
                  {project.status} · {new Date(project.createdAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
