"use client";

import { useEffect, useState } from "react";
import { getStoredSession } from "@/services/auth.service";

export function useIsAdmin() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminIdentity, setIsAdminIdentity] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const session = getStoredSession();
    if (!session) {
      setChecked(true);
      return;
    }
    fetch("/api/admin/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      credentials: "same-origin",
      body: JSON.stringify(session),
    })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setIsAdmin(!!data.isAdmin);
        setIsAdminIdentity(!!data.isAdminIdentity);
      })
      .catch(() => {
        if (!active) return;
        setIsAdmin(false);
        setIsAdminIdentity(false);
      })
      .finally(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, []);

  return { isAdmin, isAdminIdentity, checked };
}
