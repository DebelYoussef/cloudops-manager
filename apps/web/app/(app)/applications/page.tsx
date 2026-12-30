"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";

type Application = {
  id: string;
  name: string;
  version: string;
  status: "RUNNING" | "STOPPED" | "FAILED";
  server: {
    name: string;
  };
};

type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

export default function ApplicationsPage() {
  const { user, loading: roleLoading, error: roleError } = useCurrentUser();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (roleLoading || !user) return;

    let active = true;

    async function loadApplications() {
      setLoading(true);
      setError("");

      try {
        const response = await apiFetch<PaginatedResponse<Application>>(
          "/applications?page=1&limit=100"
        );

        if (active) setApplications(response.data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load applications. Check that the API is reachable."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadApplications();

    return () => {
      active = false;
    };
  }, [roleLoading, user]);

  if (roleLoading) {
    return (
      <div>
        <PageHeader
          title="Applications"
          description="Applications deployed on your servers."
        />
        <p role="status" className="text-sm text-muted-foreground">
          Checking your access…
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
      <PageHeader
        title="Applications"
        description="Applications deployed on your servers."
      />

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {error}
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
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              <tr>
                <td colSpan={4} className="p-8 text-center text-muted-foreground">
                  Loading applications...
                </td>
              </tr>
            ) : applications.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-8 text-center text-muted-foreground">
                  No applications found.
                </td>
              </tr>
            ) : (
              applications.map((application) => (
                <tr key={application.id}>
                  <td className="px-5 py-4 font-medium">{application.name}</td>
                  <td className="px-5 py-4">{application.version}</td>
                  <td className="px-5 py-4">{application.status}</td>
                  <td className="px-5 py-4">
                    {application.server.name}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
