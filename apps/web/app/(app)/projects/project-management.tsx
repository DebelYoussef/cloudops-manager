"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { UserRole } from "@/lib/use-current-user";

type EnvironmentName = "DEV" | "STAGING" | "PROD";

type Environment = {
  id: string;
  name: EnvironmentName;
  projectId: string;
};

type ProjectMember = {
  id: string;
  userId: string;
  projectId: string;
  projectRole: string;
  assignedAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    isActive: boolean;
    createdAt: string;
  };
};

type ProjectDetails = {
  id: string;
  name: string;
  members: ProjectMember[];
  environments: Environment[];
};

type User = ProjectMember["user"];

type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

const USER_PAGE_LIMIT = 100;
const ENVIRONMENT_NAMES: EnvironmentName[] = ["DEV", "STAGING", "PROD"];

async function loadAllUsers(signal: AbortSignal) {
  const firstPage = await apiFetch<PaginatedResponse<User>>(
    `/users?page=1&limit=${USER_PAGE_LIMIT}`,
    { signal },
  );
  const pageCount = Math.ceil(firstPage.total / USER_PAGE_LIMIT);
  const users = [...firstPage.data];

  for (let firstPageInBatch = 2; firstPageInBatch <= pageCount; firstPageInBatch += 8) {
    const pageNumbers = Array.from(
      {
        length: Math.min(8, pageCount - firstPageInBatch + 1),
      },
      (_, index) => firstPageInBatch + index,
    );
    const pages = await Promise.all(
      pageNumbers.map((page) =>
        apiFetch<PaginatedResponse<User>>(
          `/users?page=${page}&limit=${USER_PAGE_LIMIT}`,
          { signal },
        ),
      ),
    );
    users.push(...pages.flatMap((page) => page.data));
  }

  return [...new Map(users.map((user) => [user.id, user])).values()];
}

export function ProjectManagement({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<ProjectDetails | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [memberRoles, setMemberRoles] = useState<Record<string, string>>({});
  const [newMemberUserId, setNewMemberUserId] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("DEVOPS");
  const [newEnvironmentName, setNewEnvironmentName] =
    useState<EnvironmentName | "">("");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadManagementData() {
      setLoading(true);
      setError("");

      try {
        const [projectDetails, projectUsers] = await Promise.all([
          apiFetch<ProjectDetails>(
            `/projects/${encodeURIComponent(projectId)}`,
            { signal: controller.signal },
          ),
          loadAllUsers(controller.signal),
        ]);
        if (!active) return;

        setProject(projectDetails);
        setUsers(projectUsers);
        setMemberRoles(
          Object.fromEntries(
            projectDetails.members.map((member) => [
              member.userId,
              member.projectRole,
            ]),
          ),
        );
        setNewMemberUserId(
          projectUsers.find(
            (user) =>
              user.isActive &&
              !projectDetails.members.some(
                (member) => member.userId === user.id,
              ),
          )?.id ?? "",
        );
        setNewEnvironmentName(
          ENVIRONMENT_NAMES.find(
            (name) =>
              !projectDetails.environments.some(
                (environment) => environment.name === name,
              ),
          ) ?? "",
        );
      } catch (loadError) {
        if (active && !controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load project members and environments.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadManagementData();
    return () => {
      active = false;
      controller.abort();
    };
  }, [projectId]);

  const availableUsers = users.filter(
    (user) =>
      user.isActive &&
      !project?.members.some((member) => member.userId === user.id),
  );
  const availableEnvironmentNames = ENVIRONMENT_NAMES.filter(
    (name) =>
      !project?.environments.some((environment) => environment.name === name),
  );

  async function addMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || !newMemberUserId || !newMemberRole.trim()) return;

    setBusyAction("add-member");
    setError("");
    try {
      const member = await apiFetch<ProjectMember>(
        `/projects/${encodeURIComponent(projectId)}/members`,
        {
          method: "POST",
          body: JSON.stringify({
            userId: newMemberUserId,
            role: newMemberRole.trim(),
          }),
        },
      );
      setProject((current) =>
        current ? { ...current, members: [...current.members, member] } : current,
      );
      setMemberRoles((current) => ({
        ...current,
        [member.userId]: member.projectRole,
      }));
      setNewMemberUserId("");
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to add this project member.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function updateMemberRole(member: ProjectMember) {
    const role = (memberRoles[member.userId] ?? member.projectRole).trim();
    if (!role || role === member.projectRole) return;

    setBusyAction(`update-member-${member.userId}`);
    setError("");
    try {
      await apiFetch(
        `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(member.userId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ role }),
        },
      );
      setProject((current) =>
        current
          ? {
              ...current,
              members: current.members.map((currentMember) =>
                currentMember.userId === member.userId
                  ? { ...currentMember, projectRole: role }
                  : currentMember,
              ),
            }
          : current,
      );
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to update this project member.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function removeMember(member: ProjectMember) {
    if (
      !window.confirm(
        `Remove ${member.user.firstName} ${member.user.lastName} from this project?`,
      )
    ) {
      return;
    }

    setBusyAction(`remove-member-${member.userId}`);
    setError("");
    try {
      await apiFetch(
        `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(member.userId)}`,
        { method: "DELETE" },
      );
      setProject((current) =>
        current
          ? {
              ...current,
              members: current.members.filter(
                (currentMember) => currentMember.userId !== member.userId,
              ),
            }
          : current,
      );
      setMemberRoles((current) => {
        const next = { ...current };
        delete next[member.userId];
        return next;
      });
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to remove this project member.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function createEnvironment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newEnvironmentName) return;

    setBusyAction("create-environment");
    setError("");
    try {
      const environment = await apiFetch<Environment>(
        `/projects/${encodeURIComponent(projectId)}/environments`,
        {
          method: "POST",
          body: JSON.stringify({ name: newEnvironmentName }),
        },
      );
      setProject((current) =>
        current
          ? {
              ...current,
              environments: [...current.environments, environment],
            }
          : current,
      );
      setNewEnvironmentName(
        availableEnvironmentNames.find(
          (name) => name !== newEnvironmentName,
        ) ?? "",
      );
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to create this environment.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteEnvironment(environment: Environment) {
    if (
      !window.confirm(
        `Delete the ${environment.name} environment? This action cannot be undone.`,
      )
    ) {
      return;
    }

    setBusyAction(`delete-environment-${environment.id}`);
    setError("");
    try {
      await apiFetch(`/environments/${encodeURIComponent(environment.id)}`, {
        method: "DELETE",
      });
      setProject((current) =>
        current
          ? {
              ...current,
              environments: current.environments.filter(
                (currentEnvironment) =>
                  currentEnvironment.id !== environment.id,
              ),
            }
          : current,
      );
      setNewEnvironmentName(environment.name);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to delete this environment.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  if (loading) {
    return (
      <p role="status" className="p-5 text-sm text-muted-foreground">
        Loading members and environments...
      </p>
    );
  }

  if (!project) {
    return (
      <div className="space-y-3 p-5">
        <p role="alert" className="text-sm text-red-600">
          {error || "Project details are unavailable."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 p-4 lg:grid-cols-2">
      {error && (
        <p
          role="alert"
          className="lg:col-span-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <section className="space-y-4">
        <div>
          <h3 className="font-semibold">Project members</h3>
          <p className="text-sm text-muted-foreground">
            Add members and manage their project roles.
          </p>
        </div>

        {project.members.length === 0 ? (
          <p className="rounded-lg bg-muted/30 p-4 text-sm text-muted-foreground">
            No members are assigned to this project.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {project.members.map((member) => {
              const role = memberRoles[member.userId] ?? member.projectRole;
              return (
                <li
                  key={member.userId}
                  className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {member.user.firstName} {member.user.lastName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {member.user.email}
                    </p>
                  </div>
                  <label className="sr-only" htmlFor={`member-role-${member.userId}`}>
                    Project role for {member.user.email}
                  </label>
                  <input
                    id={`member-role-${member.userId}`}
                    value={role}
                    onChange={(event) =>
                      setMemberRoles((current) => ({
                        ...current,
                        [member.userId]: event.target.value,
                      }))
                    }
                    maxLength={100}
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm sm:w-32"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void updateMemberRole(member)}
                      disabled={
                        busyAction !== null ||
                        !role.trim() ||
                        role.trim() === member.projectRole
                      }
                      className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeMember(member)}
                      disabled={busyAction !== null}
                      className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <form
          onSubmit={addMember}
          className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2"
        >
          <label className="text-sm font-medium sm:col-span-2">
            Add a member
            <select
              required
              value={newMemberUserId}
              onChange={(event) => setNewMemberUserId(event.target.value)}
              disabled={availableUsers.length === 0 || busyAction !== null}
              className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal disabled:opacity-50"
            >
              <option value="">
                {availableUsers.length === 0
                  ? "No active users available"
                  : "Select a user"}
              </option>
              {availableUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.firstName} {user.lastName} ({user.email})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Project role
            <input
              required
              maxLength={100}
              value={newMemberRole}
              onChange={(event) => setNewMemberRole(event.target.value)}
              disabled={busyAction !== null}
              className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal disabled:opacity-50"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={
                busyAction !== null ||
                !newMemberUserId ||
                !newMemberRole.trim()
              }
              className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {busyAction === "add-member" ? "Adding..." : "Add member"}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="font-semibold">Environments</h3>
          <p className="text-sm text-muted-foreground">
            Environments currently linked to this project.
          </p>
        </div>

        {project.environments.length === 0 ? (
          <p className="rounded-lg bg-muted/30 p-4 text-sm text-muted-foreground">
            No environments are configured for this project.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {project.environments.map((environment) => (
              <li
                key={environment.id}
                className="flex items-center justify-between gap-3 p-3"
              >
                <span className="font-medium">{environment.name}</span>
                <button
                  type="button"
                  onClick={() => void deleteEnvironment(environment)}
                  disabled={busyAction !== null}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  {busyAction === `delete-environment-${environment.id}`
                    ? "Deleting..."
                    : "Delete"}
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={createEnvironment}
          className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row"
        >
          <label className="flex-1 text-sm font-medium">
            Create an environment
            <select
              required
              value={newEnvironmentName}
              onChange={(event) =>
                setNewEnvironmentName(
                  event.target.value as EnvironmentName | "",
                )
              }
              disabled={
                availableEnvironmentNames.length === 0 || busyAction !== null
              }
              className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-normal disabled:opacity-50"
            >
              <option value="">
                {availableEnvironmentNames.length === 0
                  ? "All environment types are configured"
                  : "Select an environment"}
              </option>
              {availableEnvironmentNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!newEnvironmentName || busyAction !== null}
            className="self-end rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busyAction === "create-environment"
              ? "Creating..."
              : "Create environment"}
          </button>
        </form>
      </section>
    </div>
  );
}
