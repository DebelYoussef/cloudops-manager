"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AppWindow,
  FolderKanban,
  Server,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Project = {
  id: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
};

type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

export default function DashboardPage() {
  const [projectCount, setProjectCount] = useState<number | null>(null);
  const [serverCount, setServerCount] = useState<number | null>(null);
  const [applicationCount, setApplicationCount] = useState<number | null>(
    null,
  );
  const [applicationLoading, setApplicationLoading] = useState(true);
  const [applicationError, setApplicationError] = useState("");
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const [projects, servers, recent] = await Promise.all([
          apiFetch<PaginatedResponse<Project>>("/projects?limit=1"),
          apiFetch<PaginatedResponse<unknown>>("/servers?limit=1"),
          apiFetch<PaginatedResponse<Project>>("/projects?limit=5"),
        ]);

        if (!active) return;

        setProjectCount(projects.total);
        setServerCount(servers.total);
        setRecentProjects(recent.data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load the dashboard. Check that the API is reachable.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadApplicationCount() {
      try {
        const applications =
          await apiFetch<PaginatedResponse<unknown>>("/applications?limit=1");
        if (active) setApplicationCount(applications.total);
      } catch (err) {
        if (active) {
          setApplicationError(
            err instanceof Error
              ? err.message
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
    };
  }, []);

  const cards = [
    {
      title: "Total projects",
      total: projectCount,
      href: "/projects",
      Icon: FolderKanban,
    },
    {
      title: "Total servers",
      total: serverCount,
      href: "/servers",
      Icon: Server,
    },
    {
      title: "Total applications",
      total: applicationCount,
      href: "/applications",
      Icon: AppWindow,
    },
  ];

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Infrastructure Dashboard</h1>
        <p className="mt-2 text-gray-500">
          Overview of your cloud infrastructure.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {error}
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
        {cards.map(({ title, total, href, Icon }) => (
          <Link
            key={title}
            href={href}
            className="rounded-xl border bg-card p-5 transition-colors hover:bg-muted/30"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{title}</p>
                <p className="mt-2 text-3xl font-bold">
                  {title === "Total applications"
                    ? applicationLoading
                      ? "Loading..."
                      : total
                    : loading
                      ? "Loading..."
                      : total}
                </p>
              </div>
              <Icon className="text-primary" size={28} aria-hidden="true" />
            </div>
          </Link>
        ))}
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b p-5">
          <h2 className="font-semibold">Recent projects</h2>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-muted-foreground">
            Loading recent projects...
          </p>
        ) : recentProjects.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">
            No projects found.
          </p>
        ) : (
          <ul className="divide-y">
            {recentProjects.map((project) => (
              <li
                key={project.id}
                className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium">{project.name}</span>
                <span className="text-sm text-muted-foreground">
                  {project.status} ·{" "}
                  {new Date(project.createdAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}