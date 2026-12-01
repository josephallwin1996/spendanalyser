"use client";

import { ChevronRight, Repeat } from "lucide-react";
import { CategoryIcon } from "@/components/ui/category-icon";
import { PayerAvatar } from "@/components/ui/avatar";
import { formatShortDate, todayISO } from "@/lib/dates";
import { firstName, formatMoney } from "@/lib/format";
import { frequencyShortLabel } from "@/lib/recurrence";
import type { PublicUser, UpcomingBill } from "@/lib/types";
import { cn } from "@/lib/utils";

export function dueLabel(dueDate: string) {
  const today = todayISO();
  if (dueDate < today) return `Overdue · ${formatShortDate(dueDate)}`;
  if (dueDate === today) return "Due today";
  return formatShortDate(dueDate);
}

export function BillRow({
  bill,
  members,
  currency,
  onReview,
  compact = false,
}: {
  bill: UpcomingBill;
  members: PublicUser[];
  currency: string;
  onReview?: () => void;
  compact?: boolean;
}) {
  const payer =
    bill.paidBy === "joint"
      ? "Joint"
      : firstName(members.find((member) => member.id === bill.paidBy)?.name ?? "Former member");
  const overdue = bill.dueDate < todayISO();
  const due = bill.dueDate === todayISO();

  const content = (
    <>
      <CategoryIcon categoryId={bill.type === "income" ? "income" : bill.category} size={compact ? "sm" : "md"} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-medium text-white">{bill.description}</p>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10.5px] text-muted">
          <span className={cn(overdue ? "text-coral" : due ? "text-brand" : "")}>{dueLabel(bill.dueDate)}</span>
          <span className="text-white/20">·</span>
          <PayerAvatar paidBy={bill.paidBy} members={members} size="xs" />
          <span className="truncate">{payer}</span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="text-white/20">·</span>
            <Repeat size={10} />
            {frequencyShortLabel(bill.frequency)}
          </span>
        </div>
      </div>
      <p
        className={cn(
          "num shrink-0 text-[12.5px] font-semibold tracking-tight",
          bill.type === "income" ? "text-mint" : "text-white",
        )}
      >
        {bill.type === "income" ? "+" : ""}
        {formatMoney(bill.amount, currency)}
      </p>
      {onReview ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors group-hover:bg-white/[0.06] group-hover:text-white">
          <ChevronRight size={14} />
        </span>
      ) : null}
    </>
  );

  if (onReview) {
    return (
      <button
        type="button"
        onClick={onReview}
        className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.018] sm:px-5"
      >
        {content}
      </button>
    );
  }

  return <div className="flex items-center gap-3 px-4 py-3 sm:px-5">{content}</div>;
}
