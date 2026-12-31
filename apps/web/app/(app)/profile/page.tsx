"use client";

import { PageHeader } from "@/components/page-header";
import { useCurrentUser } from "@/lib/use-current-user";

export default function ProfilePage() {
  const { user, loading, error } = useCurrentUser();

  return (
    <div>
      <PageHeader
        title="Profile"
        description="Your account information from the authenticated user profile."
      />

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your profile...
        </p>
      ) : error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600"
        >
          {error}
        </p>
      ) : user ? (
        <section
          aria-label="Profile details"
          className="max-w-2xl rounded-xl border bg-card p-5 sm:p-6"
        >
          <dl className="grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">First name</dt>
              <dd className="mt-1 font-medium">{user.firstName}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Last name</dt>
              <dd className="mt-1 font-medium">{user.lastName}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">Email</dt>
              <dd className="mt-1 break-all font-medium">{user.email}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Role</dt>
              <dd className="mt-1 font-medium">{user.role}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">User ID</dt>
              <dd className="mt-1 break-all font-mono text-sm">{user.id}</dd>
            </div>
          </dl>
        </section>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Your profile information is unavailable.
        </p>
      )}
    </div>
  );
}
