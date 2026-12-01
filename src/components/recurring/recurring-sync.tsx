"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { syncRecurring } from "@/app/actions/recurring";
import { todayISO } from "@/lib/dates";

/**
 * Catches up on due auto-post rules once per household per day.
 * The cron route is optional; this is the reliable path for self-hosted apps.
 */
export function RecurringSync({ householdId }: { householdId: string }) {
  const router = useRouter();

  useEffect(() => {
    const key = `tandem:recurring-sync:${householdId}:${todayISO()}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      // Storage can be blocked in private browsing. The server action is idempotent.
    }

    let cancelled = false;
    syncRecurring()
      .then((result) => {
        if (!cancelled && result.posted > 0) router.refresh();
      })
      .catch(() => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore storage failures.
        }
      });

    return () => {
      cancelled = true;
    };
  }, [householdId, router]);

  return null;
}
