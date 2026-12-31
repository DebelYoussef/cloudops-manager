"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";

type ApplicationStatus = "RUNNING" | "STOPPED" | "FAILED";

type Application = {
  id: string;
  name: string;
  version: string;
  status: ApplicationStatus;
  serverId: string;
  server: {
    name: string;
  };
};

type Server = {
  id: string;
  name: string;
};

type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

type ApplicationForm = {
  name: string;
  version: string;
  serverId: string;
  status: ApplicationStatus;
};

const PAGE_LIMIT = 100;

async function fetchAllPages<T extends { id: string }>(
  endpoint: string,
  signal: AbortSignal,
) {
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

  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

const emptyForm: ApplicationForm = {
  name: "",
  version: "",
  serverId: "",
  status: "RUNNING",
};

export default function ApplicationsPage() {
  const { user, loading: roleLoading, error: roleError } = useCurrentUser();
  const userId = user?.id;
  const canManageApplications =
    user?.role === "ADMIN" || user?.role === "DEVOPS";

  const [applications, setApplications] = useState<Application[]>([]);
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [serversLoading, setServersLoading] = useState(false);
  const [error, setError] = useState("");
  const [serversError, setServersError] = useState("");
  const [reload, setReload] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingApplication, setEditingApplication] =
    useState<Application | null>(null);
  const [form, setForm] = useState<ApplicationForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (roleLoading || !userId) return;

    let active = true;
    const controller = new AbortController();

    async function loadApplications() {
      setLoading(true);
      setError("");

      try {
        const result = await fetchAllPages<Application>(
          "/applications",
          controller.signal,
        );
        if (active) setApplications(result);
      } catch (loadError) {
        if (active && !controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load applications.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadApplications();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reload, roleLoading, userId]);

  useEffect(() => {
    if (roleLoading || !userId || !canManageApplications) return;

    let active = true;
    const controller = new AbortController();

    async function loadServers() {
      setServersLoading(true);
      setServersError("");

      try {
        const result = await fetchAllPages<Server>(
          "/servers",
          controller.signal,
        );
        if (active) setServers(result);
      } catch (loadError) {
        if (active && !controller.signal.aborted) {
          setServersError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load servers for the application form.",
          );
        }
      } finally {
        if (active) setServersLoading(false);
      }
    }

    void loadServers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [canManageApplications, roleLoading, userId]);

  function openCreateForm() {
    if (!canManageApplications) return;
    setEditingApplication(null);
    setForm({
      ...emptyForm,
      serverId: servers[0]?.id ?? "",
    });
    setError("");
    setModalOpen(true);
  }

  function openEditForm(application: Application) {
    if (!canManageApplications) return;
    setEditingApplication(application);
    setForm({
      name: application.name,
      version: application.version,
      serverId: application.serverId,
      status: application.status,
    });
    setError("");
    setModalOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageApplications) return;

    setSaving(true);
    setError("");

    try {
      if (editingApplication) {
        await apiFetch<Application>(
          `/applications/${encodeURIComponent(editingApplication.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              version: form.version.trim(),
              status: form.status,
            }),
          },
        );
      } else {
        await apiFetch<Application>("/applications", {
          method: "POST",
          body: JSON.stringify({
            name: form.name.trim(),
            version: form.version.trim(),
            serverId: form.serverId,
          }),
        });
      }

      setModalOpen(false);
      setEditingApplication(null);
      setForm(emptyForm);
      setReload((previous) => previous + 1);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save the application.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteApplication(application: Application) {
    if (!canManageApplications) return;
    if (
      !window.confirm(
        `Delete ${application.name}? This action cannot be undone.`,
      )
    ) {
      return;
    }

    setDeletingId(application.id);
    setError("");
    try {
      await apiFetch(`/applications/${encodeURIComponent(application.id)}`, {
        method: "DELETE",
      });
      setReload((previous) => previous + 1);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete the application.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (roleLoading) {
    return (
      <div>
        <PageHeader
          title="Applications"
          description="Applications deployed on your servers."
        />
        <p role="status" className="text-sm text-muted-foreground">
          Checking your access...
        </p>
      </div>
    );
  }

  if (roleError || !user) {
    return (
      <div>
        <PageHeader
          title="Applications"
          description="Applications deployed on your servers."
        />
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          Unable to verify your role:{" "}
          {roleError || "Your user profile is unavailable."}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <PageHeader
          title="Applications"
          description="Applications deployed on your servers."
        />
        {canManageApplications && (
          <button
            type="button"
            onClick={openCreateForm}
            disabled={serversLoading || !!serversError || servers.length === 0}
            className="mb-6 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add application
          </button>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {error}
        </p>
      )}
      {serversError && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {serversError}
        </p>
      )}
      {canManageApplications && serversLoading && (
        <p role="status" className="mb-4 text-sm text-muted-foreground">
          Loading available servers...
        </p>
      )}
      {canManageApplications && !serversLoading && !serversError && servers.length === 0 && (
        <p className="mb-4 rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          Create or assign a server before adding an application.{" "}
          <Link href="/servers" className="text-primary underline">
            View servers
          </Link>
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-5 py-4 font-medium">Application</th>
              <th className="px-5 py-4 font-medium">Version</th>
              <th className="px-5 py-4 font-medium">Status</th>
              <th className="px-5 py-4 font-medium">Server</th>
              {canManageApplications && (
                <th className="px-5 py-4 text-right font-medium">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              <tr>
                <td
                  colSpan={canManageApplications ? 5 : 4}
                  className="p-8 text-center text-muted-foreground"
                >
                  Loading applications...
                </td>
              </tr>
            ) : applications.length === 0 ? (
              <tr>
                <td
                  colSpan={canManageApplications ? 5 : 4}
                  className="p-8 text-center text-muted-foreground"
                >
                  No applications found.
                </td>
              </tr>
            ) : (
              applications.map((application) => (
                <tr key={application.id}>
                  <td className="px-5 py-4 font-medium">{application.name}</td>
                  <td className="px-5 py-4">{application.version}</td>
                  <td className="px-5 py-4">{application.status}</td>
                  <td className="px-5 py-4">{application.server.name}</td>
                  {canManageApplications && (
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditForm(application)}
                          className="rounded-md border px-3 py-1.5 hover:bg-muted"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteApplication(application)}
                          disabled={deletingId === application.id || saving}
                          className="rounded-md border border-red-200 px-3 py-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {deletingId === application.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && canManageApplications && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-lg rounded-xl border bg-background shadow-xl">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-lg font-semibold">
                  {editingApplication ? "Edit application" : "Add application"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {editingApplication
                    ? "Update the version or status."
                    : "Choose the server and application details."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                aria-label="Close dialog"
                className="rounded-md px-3 py-1 hover:bg-muted disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600"
                >
                  {error}
                </p>
              )}
              {editingApplication ? (
                <p className="text-sm">
                  Application: <strong>{editingApplication.name}</strong>
                </p>
              ) : (
                <label className="block text-sm font-medium">
                  Name
                  <input
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  />
                </label>
              )}

              <label className="block text-sm font-medium">
                Version
                <input
                  required
                  maxLength={50}
                  value={form.version}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      version: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                />
              </label>

              {editingApplication ? (
                <label className="block text-sm font-medium">
                  Status
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        status: event.target.value as ApplicationStatus,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  >
                    <option value="RUNNING">Running</option>
                    <option value="STOPPED">Stopped</option>
                    <option value="FAILED">Failed</option>
                  </select>
                </label>
              ) : (
                <label className="block text-sm font-medium">
                  Server
                  <select
                    required
                    value={form.serverId}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        serverId: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-normal"
                  >
                    <option value="">Select a server</option>
                    {servers.map((server) => (
                      <option key={server.id} value={server.id}>
                        {server.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    !form.version.trim() ||
                    (!editingApplication &&
                      (!form.name.trim() || !form.serverId))
                  }
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingApplication
                      ? "Save changes"
                      : "Create application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
