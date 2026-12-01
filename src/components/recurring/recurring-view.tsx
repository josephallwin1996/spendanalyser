"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CalendarDays,
  Pause,
  Pencil,
  Play,
  Repeat,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { deleteRecurringRule, setRecurringRuleActive } from "@/app/actions/recurring";
import { BillRow } from "@/components/recurring/bill-row";
import { ConfirmBillDialog } from "@/components/recurring/confirm-bill-dialog";
import { AddRecurringButton, RecurringDialog } from "@/components/recurring/recurring-dialog";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Avatar, JointAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { addDays, frequencyLabel, frequencyShortLabel, isRuleFinished } from "@/lib/recurrence";
import { formatShortDate, todayISO } from "@/lib/dates";
import { firstName, formatMoney } from "@/lib/format";
import type { PublicUser, RecurringRule, UpcomingBill } from "@/lib/types";
import { cn } from "@/lib/utils";

function payerName(paidBy: string, members: PublicUser[]) {
  if (paidBy === "joint") return "Joint";
  return firstName(members.find((member) => member.id === paidBy)?.name ?? "Former member");
}

function ruleStatus(rule: RecurringRule, today: string) {
  if (isRuleFinished(rule)) return { label: "Completed", tone: "muted" as const };
  if (!rule.isActive) return { label: "Paused", tone: "muted" as const };
  if (rule.nextDueDate <= today) return { label: "Due", tone: "coral" as const };
  return { label: "Active", tone: "brand" as const };
}

export function RecurringView({
  rules,
  upcoming,
  members,
  currency,
}: {
  rules: RecurringRule[];
  upcoming: UpcomingBill[];
  members: PublicUser[];
  currency: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [deleting, setDeleting] = useState<RecurringRule | null>(null);
  const [confirming, setConfirming] = useState<UpcomingBill | null>(null);
  const [rowPending, startRowAction] = useTransition();
  const [deletePending, startDelete] = useTransition();
  const today = todayISO();

  const due = upcoming.filter((bill) => bill.dueDate <= today);
  const weekEnd = addDays(today, 7);
  const thisWeek = upcoming.filter((bill) => bill.dueDate > today && bill.dueDate <= weekEnd);
  const later = upcoming.filter((bill) => bill.dueDate > weekEnd);

  function toggleRule(rule: RecurringRule) {
    startRowAction(async () => {
      const result = await setRecurringRuleActive(rule.id, !rule.isActive);
      if (result.status === "success") {
        toast.success(result.message ?? "Recurring item updated.");
        router.refresh();
      } else {
        toast.error(result.message ?? "Could not update that recurring item.");
      }
    });
  }

  function confirmDelete() {
    if (!deleting) return;
    startDelete(async () => {
      const result = await deleteRecurringRule(deleting.id);
      if (result.status === "success") {
        toast.success(result.message ?? "Recurring item deleted.");
        setDeleting(null);
        router.refresh();
      } else {
        toast.error(result.message ?? "Could not delete that recurring item.");
      }
    });
  }

  return (
    <div className={cn("space-y-4 transition-opacity", rowPending && "opacity-70")}>
      {due.length > 0 ? (
        <Card className="overflow-hidden border-coral/15">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.055] bg-coral/[0.035] px-4 py-3 sm:px-5">
            <div>
              <p className="text-[10.5px] font-medium uppercase tracking-[0.15em] text-coral/90">Due now</p>
              <h2 className="mt-0.5 text-[14px] font-semibold tracking-tight text-white">
                {due.length} {due.length === 1 ? "occurrence needs" : "occurrences need"} a look
              </h2>
            </div>
            <span className="grid size-9 place-items-center rounded-xl bg-coral/10 text-coral">
              <CalendarClock size={17} />
            </span>
          </div>
          <div className="divide-y divide-white/[0.035]">
            {due.map((bill) => (
              <BillRow
                key={`${bill.ruleId}-${bill.dueDate}`}
                bill={bill}
                members={members}
                currency={currency}
                onReview={() => setConfirming(bill)}
              />
            ))}
          </div>
          <p className="border-t border-white/[0.05] px-4 py-2.5 text-[10.5px] text-muted sm:px-5">
            Auto-post items are normally recorded for you. Open one to adjust the amount or skip it.
          </p>
        </Card>
      ) : null}

      {thisWeek.length > 0 || later.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.055] px-4 py-3 sm:px-5">
            <div>
              <p className="text-[10.5px] font-medium uppercase tracking-[0.15em] text-muted">The next 30 days</p>
              <h2 className="mt-0.5 text-[14px] font-semibold tracking-tight text-white">
                What&apos;s coming up
              </h2>
            </div>
            <span className="grid size-9 place-items-center rounded-xl bg-brand/10 text-brand">
              <CalendarDays size={17} />
            </span>
          </div>

          {thisWeek.length > 0 ? (
            <div>
              <p className="px-4 pt-3 text-[10px] font-medium uppercase tracking-[0.13em] text-muted sm:px-5">
                This week
              </p>
              <div className="mt-1 divide-y divide-white/[0.035]">
                {thisWeek.map((bill) => (
                  <BillRow
                    key={`${bill.ruleId}-${bill.dueDate}`}
                    bill={bill}
                    members={members}
                    currency={currency}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {later.length > 0 ? (
            <div className={cn(thisWeek.length > 0 && "border-t border-white/[0.05]")}>
              <p className="px-4 pt-3 text-[10px] font-medium uppercase tracking-[0.13em] text-muted sm:px-5">
                Later
              </p>
              <div className="mt-1 divide-y divide-white/[0.035]">
                {later.map((bill) => (
                  <BillRow
                    key={`${bill.ruleId}-${bill.dueDate}`}
                    bill={bill}
                    members={members}
                    currency={currency}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      {due.length === 0 && thisWeek.length === 0 && later.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl border border-white/[0.07] bg-white/[0.025] text-muted">
            <Repeat size={24} />
          </span>
          <h2 className="mt-5 text-[15px] font-semibold text-white">Nothing on autopilot yet</h2>
          <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted">
            Add rent, salary, or a subscription. We&apos;ll keep the ledger warm and show what&apos;s due next.
          </p>
          <div className="mt-5">
            <AddRecurringButton members={members} currency={currency} label="Add your first" />
          </div>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.055] px-4 py-3 sm:px-5">
          <div>
            <p className="text-[10.5px] font-medium uppercase tracking-[0.15em] text-muted">Automations</p>
            <h2 className="mt-0.5 text-[14px] font-semibold tracking-tight text-white">
              All recurring items
            </h2>
          </div>
          <span className="text-[11px] text-muted">
            {rules.length} {rules.length === 1 ? "item" : "items"}
          </span>
        </div>

        {rules.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-[12.5px] text-muted">No recurring items yet.</p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.035]">
            {rules.map((rule) => {
              const status = ruleStatus(rule, today);
              const finished = isRuleFinished(rule);
              return (
                <li
                  key={rule.id}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.018] sm:px-5"
                >
                  <CategoryIcon
                    categoryId={rule.type === "income" ? "income" : rule.category}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-[13px] font-medium text-white">{rule.description}</p>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide",
                          status.tone === "coral" && "bg-coral/12 text-coral",
                          status.tone === "brand" && "bg-brand/10 text-brand",
                          status.tone === "muted" && "bg-white/[0.05] text-muted",
                        )}
                      >
                        {status.label}
                      </span>
                    </div>
                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-muted">
                      <span>{frequencyLabel(rule.frequency)}</span>
                      <span className="text-white/20">·</span>
                      <span>
                        {finished
                          ? "Finished"
                          : rule.isActive
                            ? `Next ${rule.nextDueDate === today ? "today" : formatShortDate(rule.nextDueDate)}`
                            : `Was next ${formatShortDate(rule.nextDueDate)}`}
                      </span>
                      <span className="text-white/20">·</span>
                      <span className="inline-flex items-center gap-1">
                        {rule.paidBy === "joint" ? (
                          <JointAvatar size="xs" />
                        ) : (
                          <Avatar
                            name={
                              members.find((member) => member.id === rule.paidBy)?.name ?? "Former member"
                            }
                            color={
                              members.find((member) => member.id === rule.paidBy)?.color ?? "#94A3B8"
                            }
                            size="xs"
                          />
                        )}
                        {payerName(rule.paidBy, members)}
                      </span>
                      <span className="hidden text-white/20 sm:inline">·</span>
                      <span className="hidden rounded-full border border-white/[0.07] px-1.5 py-0.5 text-[9.5px] sm:inline">
                        {rule.autoPost ? "Auto-post" : "Review"}
                      </span>
                    </div>
                  </div>

                  <p
                    className={cn(
                      "num shrink-0 text-right text-[13px] font-semibold tracking-tight",
                      rule.type === "income" ? "text-mint" : "text-white",
                    )}
                  >
                    {rule.type === "income" ? "+" : ""}
                    {formatMoney(rule.amount, currency)}
                    <span className="block text-[9.5px] font-normal text-muted">
                      {frequencyShortLabel(rule.frequency)}
                    </span>
                  </p>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {!finished ? (
                      <button
                        type="button"
                        onClick={() => toggleRule(rule)}
                        disabled={rowPending}
                        aria-label={rule.isActive ? `Pause ${rule.description}` : `Resume ${rule.description}`}
                        title={rule.isActive ? "Pause" : "Resume"}
                        className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                      >
                        {rule.isActive ? <Pause size={13} /> : <Play size={13} />}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setEditing(rule)}
                      aria-label={`Edit ${rule.description}`}
                      title="Edit"
                      className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(rule)}
                      aria-label={`Delete ${rule.description}`}
                      title="Delete"
                      className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <RecurringDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        members={members}
        currency={currency}
        rule={editing}
      />

      <ConfirmBillDialog
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        bill={confirming}
        members={members}
        currency={currency}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Delete this recurring item?"
        description={
          deleting
            ? `“${deleting.description}” will stop repeating. Transactions already in your ledger stay untouched.`
            : ""
        }
        confirmLabel="Delete"
        pending={deletePending}
      />
    </div>
  );
}
