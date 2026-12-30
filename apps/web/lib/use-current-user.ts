"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

export type UserRole = "ADMIN" | "DEVOPS" | "VIEWER";

export type CurrentUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
};

export function useCurrentUser() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadCurrentUser() {
      try {
        const currentUser = await apiFetch<CurrentUser>("/auth/me");
        if (active) setUser(currentUser);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load your user profile.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCurrentUser();
    return () => {
      active = false;
    };
  }, []);

  function clearError() {
    setError("");
  }

  return { user, loading, error, clearError };
}
