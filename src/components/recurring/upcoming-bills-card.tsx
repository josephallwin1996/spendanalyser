"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Repeat } from "lucide-react";
import { BillRow } from "@/components/recurring/bill-row";
import { ConfirmBillDialog } from "@/components/recurring/confirm-bill-dialog";
import { Card } from "@/components/ui/card";
import { todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { PublicUser, UpcomingBill } from "@/lib/types";

export function UpcomingBillsCard({
  bills,
  members,
  currency,
}: {
  bills: UpcomingBill[];
  members: PublicUser[];
  currency: string;
}) {
  const [confirming, setConfirming] = useState<UpcomingBill | null>(null);
  const today = todayISO();
  const due = bills.filter((bill) => bill.dueDate <= today);
  const upcoming = bills.filter((bill) => bill.dueDate > today);
  const outflow = bills
    .filter((bill) => bill.type === "expense" && bill.dueDate > today)
    .reduce((sum, bill) => sum + bill.amount, 0);
  const inflow = bills
    .filter((bill) => bill.type === "income" && bill.dueDate > today)
    .reduce((sum, bill) => sum + bill.amount, 0);

  return (
    <Card className="animate-rise stagger-3 h-full p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10.5px] font-medium uppercase tracking-[0.15em] text-muted">Upcoming</p>
          <h2 className="mt-1 flex items-center gap-2 text-[15px] font-semibold tracking-tight text-white">
            Bills & income
            {due.length > 0 ? (
              <span className="rounded-full bg-coral/15 px-2 py-0.5 text-[10px] font-semibold text-coral">
                {due.length} due
              </span>
            ) : null}
          </h2>
        </div>
        <Link
          href="/recurring"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:bg-white/[0.05] hover:text-white"
        >
          Manage
          <ArrowRight size={12} />
        </Link>
      </div>

      {bills.length === 0 ? (
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-white/[0.08] px-5 py-8 text-center">
          <span className="grid size-11 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.025] text-muted">
            <CalendarClock size={20} />
          </span>
          <p className="mt-3 text-[12.5px] font-medium text-white">Nothing scheduled yet</p>
          <p className="mt-1 max-w-[230px] text-[11px] leading-relaxed text-muted">
            Add rent, salary or subscriptions and they&apos;ll show up here.
          </p>
          <Link
            href="/recurring"
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-brand/25 bg-brand/[0.07] px-3 py-1.5 text-[11.5px] font-medium text-brand transition-colors hover:bg-brand/[0.12]"
          >
            <Repeat size={12} />
            Set up recurring
          </Link>
        </div>
      ) : (
        <>
          {due.length > 0 ? (
            <div className="mt-4 overflow-hidden rounded-2xl border border-coral/15 bg-coral/[0.035]">
              <div className="flex items-center justify-between border-b border-coral/10 px-4 py-2">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.13em] text-coral/90">Due now</p>
                <p className="text-[10px] text-muted">Tap to confirm</p>
              </div>
              <div className="divide-y divide-white/[0.035]">
                {due.slice(0, 3).map((bill) => (
                  <BillRow
                    key={`${bill.ruleId}-${bill.dueDate}`}
                    bill={bill}
                    members={members}
                    currency={currency}
                    compact
                    onReview={() => setConfirming(bill)}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {upcoming.length > 0 ? (
            <div className="mt-4">
              <p className="px-1 text-[10.5px] font-medium uppercase tracking-[0.13em] text-muted">
                Next 30 days
              </p>
              <div className="mt-1.5 divide-y divide-white/[0.035]">
                {upcoming.slice(0, due.length > 0 ? 3 : 5).map((bill) => (
                  <BillRow
                    key={`${bill.ruleId}-${bill.dueDate}`}
                    bill={bill}
                    members={members}
                    currency={currency}
                    compact
                  />
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.055] pt-3 text-[10.5px] text-muted">
            <span>
              Out next 30 days{" "}
              <span className="num font-semibold text-white">{formatMoney(outflow, currency)}</span>
            </span>
            {inflow > 0 ? (
              <span>
                In{" "}
                <span className="num font-semibold text-mint">{formatMoney(inflow, currency)}</span>
              </span>
            ) : null}
          </div>
        </>
      )}

      <ConfirmBillDialog
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        bill={confirming}
        members={members}
        currency={currency}
      />
    </Card>
  );
}
