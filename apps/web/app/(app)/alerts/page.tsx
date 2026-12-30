"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";

type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type MetricType = "CPU" | "RAM";
type IncidentStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
type Operator = ">" | ">=" | "<" | "<=";

type Server = {
  id: string;
  name: string;
  ipAddress: string;
};

type AlertRule = {
  id: string;
  name: string;
  metricType: MetricType;
  operator: Operator;
  threshold: number;
  severity: Severity;
  isActive: boolean;
  createdAt: string;
  serverId: string | null;
};

type Incident = {
  id: string;
  message: string;
  valueAtTrigger: number;
  severity: Severity;
  status: IncidentStatus;
  openedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  ruleId: string;
  serverId: string;
  acknowledgedById: string | null;
};

type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

type RuleForm = {
  name: string;
  metricType: MetricType;
  operator: Operator;
  threshold: string;
  severity: Severity;
  isActive: boolean;
  serverId: string;
};

const PAGE_SIZE = 10;

const emptyRuleForm: RuleForm = {
  name: "",
  metricType: "CPU",
  operator: ">",
  threshold: "",
  severity: "MEDIUM",
  isActive: true,
  serverId: "",
};

const severityStyles: Record<Severity, string> = {
  LOW: "bg-slate-100 text-slate-700",
  MEDIUM: "bg-blue-100 text-blue-700",
  HIGH: "bg-orange-100 text-orange-700",
  CRITICAL: "bg-red-100 text-red-700",
};

const statusStyles: Record<IncidentStatus, string> = {
  OPEN: "bg-red-100 text-red-700",
  ACKNOWLEDGED: "bg-yellow-100 text-yellow-800",
  RESOLVED: "bg-green-100 text-green-700",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function ErrorMessage({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="font-semibold underline"
      >
        Dismiss
      </button>
    </div>
  );
}

export default function AlertsPage() {
  const {
    user,
    loading: identityLoading,
    error: identityError,
    clearError: clearIdentityError,
  } = useCurrentUser();

  const [servers, setServers] = useState<Server[]>([]);
  const [serversLoading, setServersLoading] = useState(true);
  const [serversError, setServersError] = useState("");

  const [tab, setTab] = useState<"incidents" | "rules">("incidents");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(true);
  const [incidentsError, setIncidentsError] = useState("");
  const [incidentStatus, setIncidentStatus] = useState("");
  const [incidentSeverity, setIncidentSeverity] = useState("");
  const [incidentServerId, setIncidentServerId] = useState("");
  const [incidentPage, setIncidentPage] = useState(1);
  const [incidentTotal, setIncidentTotal] = useState(0);
  const [actingIncidentId, setActingIncidentId] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(
    null,
  );
  const [incidentDetailLoading, setIncidentDetailLoading] = useState(false);
  const [incidentDetailError, setIncidentDetailError] = useState("");
  const incidentRequestId = useRef(0);

  const [rules, setRules] = useState<AlertRule[]>([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState("");
  const [ruleSeverity, setRuleSeverity] = useState("");
  const [ruleActive, setRuleActive] = useState("");
  const [ruleServerId, setRuleServerId] = useState("");
  const [rulesPage, setRulesPage] = useState(1);
  const [rulesTotal, setRulesTotal] = useState(0);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AlertRule | null>(null);
  const [ruleForm, setRuleForm] = useState<RuleForm>(emptyRuleForm);
  const [savingRule, setSavingRule] = useState(false);
  const [deletingRuleId, setDeletingRuleId] = useState<string | null>(null);
  const rulesRequestId = useRef(0);

  const canManageRules = user?.role === "ADMIN" || user?.role === "DEVOPS";
  const canManageGlobalRules = user?.role === "ADMIN";

  useEffect(() => {
    let cancelled = false;

    async function loadServers() {
      setServersLoading(true);
      setServersError("");
      try {
        const response = await apiFetch<PaginatedResponse<Server>>(
          "/servers?page=1&limit=100",
        );
        if (!cancelled) setServers(response.data ?? []);
      } catch (error) {
        if (!cancelled) {
          setServersError(
            error instanceof Error
              ? error.message
              : "Unable to load servers.",
          );
        }
      } finally {
        if (!cancelled) setServersLoading(false);
      }
    }

    void loadServers();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadIncidents = useCallback(async () => {
    const requestId = ++incidentRequestId.current;
    setIncidentsLoading(true);
    setIncidentsError("");
    const params = new URLSearchParams({
      page: String(incidentPage),
      limit: String(PAGE_SIZE),
    });
    if (incidentStatus) params.set("status", incidentStatus);
    if (incidentSeverity) params.set("severity", incidentSeverity);
    if (incidentServerId) params.set("serverId", incidentServerId);

    try {
      const response = await apiFetch<PaginatedResponse<Incident>>(
        `/incidents?${params.toString()}`,
      );
      if (requestId === incidentRequestId.current) {
        setIncidents(response.data ?? []);
        setIncidentTotal(response.total ?? 0);
      }
    } catch (error) {
      if (requestId === incidentRequestId.current) {
        setIncidentsError(
          error instanceof Error ? error.message : "Unable to load incidents.",
        );
      }
    } finally {
      if (requestId === incidentRequestId.current) {
        setIncidentsLoading(false);
      }
    }
  }, [incidentPage, incidentServerId, incidentSeverity, incidentStatus]);

  const loadRules = useCallback(async () => {
    const requestId = ++rulesRequestId.current;
    setRulesLoading(true);
    setRulesError("");
    const params = new URLSearchParams({
      page: String(rulesPage),
      limit: String(PAGE_SIZE),
    });
    if (ruleSeverity) params.set("severity", ruleSeverity);
    if (ruleActive) params.set("isActive", ruleActive);
    if (ruleServerId) params.set("serverId", ruleServerId);

    try {
      const response = await apiFetch<PaginatedResponse<AlertRule>>(
        `/alert-rules?${params.toString()}`,
      );
      if (requestId === rulesRequestId.current) {
        setRules(response.data ?? []);
        setRulesTotal(response.total ?? 0);
      }
    } catch (error) {
      if (requestId === rulesRequestId.current) {
        setRulesError(
          error instanceof Error
            ? error.message
            : "Unable to load alert rules.",
        );
      }
    } finally {
      if (requestId === rulesRequestId.current) {
        setRulesLoading(false);
      }
    }
  }, [ruleActive, ruleServerId, ruleSeverity, rulesPage]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      if (cancelled) return;
      await loadIncidents();
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [loadIncidents, user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      if (cancelled) return;
      await loadRules();
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [loadRules, user]);

  async function showIncidentDetails(incident: Incident) {
    setSelectedIncident(null);
    setIncidentDetailError("");
    setIncidentDetailLoading(true);
    try {
      const details = await apiFetch<Incident>(`/incidents/${incident.id}`);
      setSelectedIncident(details);
    } catch (error) {
      setIncidentDetailError(
        error instanceof Error
          ? error.message
          : "Unable to load incident details.",
      );
    } finally {
      setIncidentDetailLoading(false);
    }
  }

  async function updateIncident(
    incident: Incident,
    action: "acknowledge" | "resolve",
  ) {
    setActingIncidentId(incident.id);
    setIncidentsError("");
    try {
      await apiFetch<Incident>(`/incidents/${incident.id}/${action}`, {
        method: "PATCH",
      });
      await loadIncidents();
    } catch (error) {
      setIncidentsError(
        error instanceof Error
          ? error.message
          : `Unable to ${action} this incident.`,
      );
    } finally {
      setActingIncidentId(null);
    }
  }

  function openCreateRule() {
    setEditingRule(null);
    setRuleForm(emptyRuleForm);
    setRulesError("");
    setRuleModalOpen(true);
  }

  function openEditRule(rule: AlertRule) {
    setEditingRule(rule);
    setRuleForm({
      name: rule.name,
      metricType: rule.metricType,
      operator: rule.operator,
      threshold: String(rule.threshold),
      severity: rule.severity,
      isActive: rule.isActive,
      serverId: rule.serverId ?? "",
    });
    setRulesError("");
    setRuleModalOpen(true);
  }

  function updateRuleForm<K extends keyof RuleForm>(
    field: K,
    value: RuleForm[K],
  ) {
    setRuleForm((previous) => ({ ...previous, [field]: value }));
  }

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const threshold = Number(ruleForm.threshold);
    if (!ruleForm.name.trim() || !Number.isFinite(threshold)) {
      setRulesError("Enter a rule name and a valid threshold.");
      return;
    }
    if (!ruleForm.serverId && !canManageGlobalRules) {
      setRulesError("Select a server for this project alert rule.");
      return;
    }

    setSavingRule(true);
    setRulesError("");
    const payload = {
      name: ruleForm.name.trim(),
      metricType: ruleForm.metricType,
      operator: ruleForm.operator,
      threshold,
      severity: ruleForm.severity,
      isActive: ruleForm.isActive,
      ...(editingRule
        ? { serverId: ruleForm.serverId || null }
        : ruleForm.serverId
          ? { serverId: ruleForm.serverId }
          : {}),
    };

    try {
      if (editingRule) {
        await apiFetch<AlertRule>(`/alert-rules/${editingRule.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch<AlertRule>("/alert-rules", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setRuleModalOpen(false);
      setEditingRule(null);
      setRuleForm(emptyRuleForm);
      await loadRules();
    } catch (error) {
      setRulesError(
        error instanceof Error ? error.message : "Unable to save this rule.",
      );
    } finally {
      setSavingRule(false);
    }
  }

  async function deleteRule(rule: AlertRule) {
    if (!window.confirm(`Delete the alert rule "${rule.name}"?`)) return;
    setDeletingRuleId(rule.id);
    setRulesError("");
    try {
      await apiFetch(`/alert-rules/${rule.id}`, { method: "DELETE" });
      if (rules.length === 1 && rulesPage > 1) {
        setRulesPage((page) => page - 1);
      } else {
        await loadRules();
      }
    } catch (error) {
      setRulesError(
        error instanceof Error ? error.message : "Unable to delete this rule.",
      );
    } finally {
      setDeletingRuleId(null);
    }
  }

  const incidentPages = Math.max(1, Math.ceil(incidentTotal / PAGE_SIZE));
  const rulePages = Math.max(1, Math.ceil(rulesTotal / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alerts"
        description="Review incidents and manage project alert rules."
      />

      {identityError && (
        <ErrorMessage
          message={identityError}
          onDismiss={clearIdentityError}
        />
      )}
      {user && (
        <p className="text-sm text-muted-foreground">
          Signed in as {user.firstName} {user.lastName} · {user.role}
          {user.role === "VIEWER" && " · Read-only access"}
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-b" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "incidents"}
          onClick={() => setTab("incidents")}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${
            tab === "incidents"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Incidents
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "rules"}
          onClick={() => setTab("rules")}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${
            tab === "rules"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Alert rules
        </button>
      </div>

      {identityLoading ? (
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
          Loading your access…
        </div>
      ) : !user ? (
        <div className="rounded-xl border bg-card p-10 text-center">
          <p className="font-medium">Unable to verify your access</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in again or retry after the API is available.
          </p>
        </div>
      ) : tab === "incidents" ? (
        <section className="space-y-4" aria-label="Incidents">
          {incidentsError && (
            <ErrorMessage
              message={incidentsError}
              onDismiss={() => setIncidentsError("")}
            />
          )}
          {serversError && (
            <ErrorMessage
              message={serversError}
              onDismiss={() => setServersError("")}
            />
          )}

          <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-medium">
              Status
              <select
                value={incidentStatus}
                onChange={(event) => {
                  setIncidentStatus(event.target.value);
                  setIncidentPage(1);
                }}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
              >
                <option value="">All statuses</option>
                <option value="OPEN">Open</option>
                <option value="ACKNOWLEDGED">Acknowledged</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              Severity
              <select
                value={incidentSeverity}
                onChange={(event) => {
                  setIncidentSeverity(event.target.value);
                  setIncidentPage(1);
                }}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
              >
                <option value="">All severities</option>
                {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const).map(
                  (severity) => (
                    <option key={severity} value={severity}>
                      {severity}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="text-sm font-medium">
              Server
              <select
                value={incidentServerId}
                onChange={(event) => {
                  setIncidentServerId(event.target.value);
                  setIncidentPage(1);
                }}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
              >
                <option value="">All servers</option>
                {servers.map((server) => (
                  <option key={server.id} value={server.id}>
                    {server.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => void loadIncidents()}
                disabled={incidentsLoading}
                className="w-full rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                {incidentsLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {incidentsLoading ? (
              <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
                Loading incidents…
              </div>
            ) : incidents.length === 0 ? (
              <div className="rounded-xl border bg-card p-10 text-center">
                <p className="font-medium">No incidents found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  There are no incidents matching these filters.
                </p>
              </div>
            ) : (
              incidents.map((incident) => (
                <article
                  key={incident.id}
                  className="rounded-xl border bg-card p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium">
                        {incident.message}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Server:{" "}
                        {servers.find((server) => server.id === incident.serverId)
                          ?.name ?? incident.serverId}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${severityStyles[incident.severity]}`}
                      >
                        {incident.severity}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[incident.status]}`}
                      >
                        {incident.status}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      Opened {formatDate(incident.openedAt)} · Trigger value{" "}
                      {incident.valueAtTrigger}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void showIncidentDetails(incident)}
                        className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
                      >
                        Details
                      </button>
                      {canManageRules && incident.status === "OPEN" && (
                        <button
                          type="button"
                          disabled={actingIncidentId === incident.id}
                          onClick={() => void updateIncident(incident, "acknowledge")}
                          className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
                        >
                          {actingIncidentId === incident.id
                            ? "Working…"
                            : "Acknowledge"}
                        </button>
                      )}
                      {canManageRules && incident.status !== "RESOLVED" && (
                        <button
                          type="button"
                          disabled={actingIncidentId === incident.id}
                          onClick={() => void updateIncident(incident, "resolve")}
                          className="rounded-md border border-green-200 px-3 py-1.5 text-sm text-green-700 hover:bg-green-50 disabled:opacity-50"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          <Pagination
            page={incidentPage}
            pages={incidentPages}
            total={incidentTotal}
            loading={incidentsLoading}
            onPageChange={setIncidentPage}
          />
        </section>
      ) : (
        <section className="space-y-4" aria-label="Alert rules">
          {rulesError && (
            <ErrorMessage
              message={rulesError}
              onDismiss={() => setRulesError("")}
            />
          )}
          {serversError && (
            <ErrorMessage
              message={serversError}
              onDismiss={() => setServersError("")}
            />
          )}

          <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-medium">
              Severity
              <select
                value={ruleSeverity}
                onChange={(event) => {
                  setRuleSeverity(event.target.value);
                  setRulesPage(1);
                }}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
              >
                <option value="">All severities</option>
                {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const).map(
                  (severity) => (
                    <option key={severity} value={severity}>
                      {severity}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="text-sm font-medium">
              Activity
              <select
                value={ruleActive}
                onChange={(event) => {
                  setRuleActive(event.target.value);
                  setRulesPage(1);
                }}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
              >
                <option value="">All rules</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              Server
              <select
                value={ruleServerId}
                onChange={(event) => {
                  setRuleServerId(event.target.value);
                  setRulesPage(1);
                }}
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
              >
                <option value="">All servers</option>
                {servers.map((server) => (
                  <option key={server.id} value={server.id}>
                    {server.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => void loadRules()}
                disabled={rulesLoading}
                className="flex-1 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                {rulesLoading ? "Refreshing…" : "Refresh"}
              </button>
              {canManageRules && (
                <button
                  type="button"
                  onClick={openCreateRule}
                  className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  Add rule
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {rulesLoading ? (
              <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground md:col-span-2">
                Loading alert rules…
              </div>
            ) : rules.length === 0 ? (
              <div className="rounded-xl border bg-card p-10 text-center md:col-span-2">
                <p className="font-medium">No alert rules found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  There are no rules matching these filters.
                </p>
              </div>
            ) : (
              rules.map((rule) => (
                <article key={rule.id} className="rounded-xl border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words font-semibold">{rule.name}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {rule.metricType} {rule.operator} {rule.threshold}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${severityStyles[rule.severity]}`}
                      >
                        {rule.severity}
                      </span>
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                        {rule.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {rule.serverId
                      ? `Server: ${servers.find((server) => server.id === rule.serverId)?.name ?? rule.serverId}`
                      : "Global rule"}
                  </p>
                  {canManageRules && (rule.serverId !== null || canManageGlobalRules) && (
                    <div className="mt-4 flex justify-end gap-2 border-t pt-3">
                      <button
                        type="button"
                        onClick={() => openEditRule(rule)}
                        className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingRuleId === rule.id}
                        onClick={() => void deleteRule(rule)}
                        className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deletingRuleId === rule.id ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          <Pagination
            page={rulesPage}
            pages={rulePages}
            total={rulesTotal}
            loading={rulesLoading}
            onPageChange={setRulesPage}
          />
        </section>
      )}

      {selectedIncident && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedIncident(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="incident-details-title"
            className="my-8 w-full max-w-xl rounded-xl bg-background p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="incident-details-title" className="text-lg font-semibold">
                  Incident details
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedIncident.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncident(null)}
                aria-label="Close incident details"
                className="rounded-md border px-3 py-1 text-sm hover:bg-muted"
              >
                Close
              </button>
            </div>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <Detail label="Status" value={selectedIncident.status} />
              <Detail label="Severity" value={selectedIncident.severity} />
              <Detail label="Rule ID" value={selectedIncident.ruleId} />
              <Detail label="Server ID" value={selectedIncident.serverId} />
              <Detail
                label="Value at trigger"
                value={String(selectedIncident.valueAtTrigger)}
              />
              <Detail
                label="Acknowledged by"
                value={selectedIncident.acknowledgedById ?? "—"}
              />
              <Detail
                label="Opened"
                value={formatDate(selectedIncident.openedAt)}
              />
              <Detail
                label="Acknowledged"
                value={formatDate(selectedIncident.acknowledgedAt)}
              />
              <Detail
                label="Resolved"
                value={formatDate(selectedIncident.resolvedAt)}
              />
            </dl>
          </section>
        </div>
      )}

      {incidentDetailLoading && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="status"
        >
          <div className="rounded-xl bg-background p-6 shadow-xl">
            Loading incident details…
          </div>
        </div>
      )}

      {incidentDetailError && (
        <div className="fixed inset-x-4 bottom-4 z-[60] mx-auto max-w-xl">
          <ErrorMessage
            message={incidentDetailError}
            onDismiss={() => setIncidentDetailError("")}
          />
        </div>
      )}

      {ruleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="rule-form-title"
            className="my-8 w-full max-w-2xl rounded-xl bg-background p-6 shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="rule-form-title" className="text-xl font-semibold">
                  {editingRule ? "Edit alert rule" : "Create alert rule"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Configure the metric threshold and severity.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                aria-label="Close rule form"
                className="rounded-md border px-3 py-1 hover:bg-muted"
              >
                Close
              </button>
            </div>

            {rulesError && (
              <div className="mb-4">
                <ErrorMessage
                  message={rulesError}
                  onDismiss={() => setRulesError("")}
                />
              </div>
            )}
            {serversError && (
              <div className="mb-4">
                <ErrorMessage
                  message={serversError}
                  onDismiss={() => setServersError("")}
                />
              </div>
            )}

            <form onSubmit={saveRule} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium sm:col-span-2">
                  Rule name
                  <input
                    required
                    value={ruleForm.name}
                    onChange={(event) =>
                      updateRuleForm("name", event.target.value)
                    }
                    className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  />
                </label>
                <label className="text-sm font-medium">
                  Metric
                  <select
                    value={ruleForm.metricType}
                    onChange={(event) =>
                      updateRuleForm("metricType", event.target.value as MetricType)
                    }
                    className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  >
                    <option value="CPU">CPU</option>
                    <option value="RAM">RAM</option>
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Operator
                  <select
                    value={ruleForm.operator}
                    onChange={(event) =>
                      updateRuleForm("operator", event.target.value as Operator)
                    }
                    className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  >
                    <option value="&gt;">&gt;</option>
                    <option value="&gt;=">&gt;=</option>
                    <option value="&lt;">&lt;</option>
                    <option value="&lt;=">&lt;=</option>
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Threshold
                  <input
                    required
                    type="number"
                    step="any"
                    value={ruleForm.threshold}
                    onChange={(event) =>
                      updateRuleForm("threshold", event.target.value)
                    }
                    className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  />
                </label>
                <label className="text-sm font-medium">
                  Severity
                  <select
                    value={ruleForm.severity}
                    onChange={(event) =>
                      updateRuleForm("severity", event.target.value as Severity)
                    }
                    className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  >
                    {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const).map(
                      (severity) => (
                        <option key={severity} value={severity}>
                          {severity}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="text-sm font-medium sm:col-span-2">
                  Server
                  <select
                    required={!canManageGlobalRules}
                    value={ruleForm.serverId}
                    onChange={(event) =>
                      updateRuleForm("serverId", event.target.value)
                    }
                    disabled={serversLoading}
                    className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal disabled:opacity-50"
                  >
                    <option
                      value=""
                      disabled={!canManageGlobalRules}
                    >
                      {canManageGlobalRules
                        ? "Global rule"
                        : serversLoading
                          ? "Loading servers…"
                          : "Select a server"}
                    </option>
                    {servers.map((server) => (
                      <option key={server.id} value={server.id}>
                        {server.name} · {server.ipAddress}
                      </option>
                    ))}
                  </select>
                  {canManageGlobalRules && (
                    <span className="mt-1 block font-normal text-muted-foreground">
                      Leave as Global rule to apply this rule to every server.
                    </span>
                  )}
                </label>
                <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={ruleForm.isActive}
                    onChange={(event) =>
                      updateRuleForm("isActive", event.target.checked)
                    }
                    className="size-4 accent-primary"
                  />
                  Active
                </label>
              </div>
              <div className="flex flex-wrap justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="rounded-lg border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    savingRule ||
                    serversLoading ||
                    (!canManageGlobalRules && servers.length === 0)
                  }
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                >
                  {savingRule
                    ? "Saving…"
                    : editingRule
                      ? "Save changes"
                      : "Create rule"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function Pagination({
  page,
  pages,
  total,
  loading,
  onPageChange,
}: {
  page: number;
  pages: number;
  total: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">
        {total} result(s) · Page {page} of {pages}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= pages || loading}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words font-medium">{value}</dd>
    </div>
  );
}
