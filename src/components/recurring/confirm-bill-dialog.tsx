"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, SkipForward, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { confirmRecurringBill, skipRecurringBill } from "@/app/actions/recurring";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Avatar, JointAvatar } from "@/components/ui/avatar";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input, Spinner } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button";
import { idleState } from "@/lib/action-state";
import { getCategory } from "@/lib/categories";
import { formatFullDate, todayISO } from "@/lib/dates";
import { currencySymbol, firstName } from "@/lib/format";
import type { PublicUser, UpcomingBill } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ConfirmBillDialog({
  open,
  onClose,
  bill,
  members,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  bill: UpcomingBill | null;
  members: PublicUser[];
  currency: string;
}) {
  if (!open || !bill) return null;
  return (
    <ConfirmBillDialogContent
      key={`${bill.ruleId}-${bill.dueDate}`}
      onClose={onClose}
      bill={bill}
      members={members}
      currency={currency}
    />
  );
}

function ConfirmBillDialogContent({
  onClose,
  bill,
  members,
  currency,
}: {
  onClose: () => void;
  bill: UpcomingBill;
  members: PublicUser[];
  currency: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(confirmRecurringBill, idleState);
  const [skipPending, startSkip] = useTransition();
  const handled = useRef(false);
  const [paidBy, setPaidBy] = useState(
    bill.paidBy === "joint" && bill.type === "income" ? members[0]?.id ?? "joint" : bill.paidBy,
  );
  const category = getCategory(bill.category);
  const symbol = currencySymbol(currency);
  const overdue = bill.dueDate < todayISO();
  const isIncome = bill.type === "income";

  useEffect(() => {
    if (state.status === "success" && !handled.current) {
      handled.current = true;
      toast.success(state.message ?? "Bill handled.");
      router.refresh();
      onClose();
    }
  }, [state, router, onClose]);

  function skip() {
    startSkip(async () => {
      const result = await skipRecurringBill(bill.ruleId, bill.dueDate);
      if (result.status === "success") {
        toast.success(result.message ?? "Bill skipped.");
        router.refresh();
        onClose();
      } else {
        toast.error(result.message ?? "Could not skip that bill.");
      }
    });
  }

  const busy = pending || skipPending;

  return (
    <Dialog
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title={isIncome ? "Confirm income" : "Confirm this bill"}
      description={
        overdue
          ? `This was due on ${formatFullDate(bill.dueDate)}. Adjust anything that changed before you record it.`
          : `Due ${formatFullDate(bill.dueDate)}. Adjust anything that changed before you record it.`
      }
      eyebrow="Needs a look"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={skip}
            disabled={busy}
            className={buttonClass("ghost", "md", "text-[12.5px]")}
          >
            {skipPending ? <Spinner className="size-3.5" /> : <SkipForward size={14} />}
            Skip this one
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={busy} className={buttonClass("ghost", "md")}>
              Cancel
            </button>
            <button
              type="submit"
              form="confirm-bill-form"
              disabled={busy}
              className={buttonClass("primary", "md", "min-w-[132px]")}
            >
              {pending ? <Spinner /> : <Check size={15} />}
              {pending ? "Saving…" : bill.autoPost ? "Post now" : isIncome ? "Add income" : "Mark as paid"}
            </button>
          </div>
        </div>
      }
    >
      <form id="confirm-bill-form" action={formAction} className="space-y-5">
        <input type="hidden" name="ruleId" value={bill.ruleId} />
        <input type="hidden" name="dueDate" value={bill.dueDate} />
        <input type="hidden" name="paidBy" value={paidBy} />

        {state.status === "error" && state.message ? <FormAlert>{state.message}</FormAlert> : null}

        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
          <CategoryIcon categoryId={isIncome ? "income" : bill.category} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-white">{bill.description}</p>
            <p className="mt-0.5 text-[11px]" style={{ color: category.color }}>
              {category.label}
            </p>
          </div>
          <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] text-muted">
            {bill.autoPost ? "Auto-post" : "Review"}
          </span>
        </div>

        <div>
          <label htmlFor="confirm-amount" className="mb-1.5 block text-[12px] font-medium text-[#B7BCC8]">
            Amount
          </label>
          <div
            className={cn(
              "flex items-center gap-1 rounded-2xl border bg-white/[0.03] px-4 transition focus-within:border-brand/45 focus-within:ring-4 focus-within:ring-brand/[0.07]",
              state.fieldErrors?.amount ? "border-red-400/40" : "border-white/[0.09]",
            )}
          >
            <span className="text-xl font-medium text-muted">{symbol}</span>
            <input
              id="confirm-amount"
              name="amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              defaultValue={bill.amount}
              required
              className="num h-16 w-full bg-transparent text-[34px] font-semibold tracking-tight text-white outline-none placeholder:text-muted/25"
            />
          </div>
          {state.fieldErrors?.amount ? (
            <p className="mt-1.5 text-[11.5px] text-red-300">{state.fieldErrors.amount}</p>
          ) : null}
        </div>

        <Field label="Description" htmlFor="confirm-description" error={state.fieldErrors?.description}>
          <Input
            id="confirm-description"
            name="description"
            defaultValue={bill.description}
            maxLength={80}
            required
            hasError={Boolean(state.fieldErrors?.description)}
          />
        </Field>

        <div>
          <span className="mb-2 block text-[12px] font-medium text-[#B7BCC8]">
            {isIncome ? "Received by" : "Paid by"}
          </span>
          <div className="flex flex-wrap gap-2">
            {members.map((member) => {
              const active = paidBy === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setPaidBy(member.id)}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-[12px] font-medium transition-all",
                    active
                      ? "border-white/[0.18] bg-white/[0.07] text-white"
                      : "border-white/[0.07] bg-white/[0.02] text-muted hover:text-white",
                  )}
                >
                  <Avatar name={member.name} color={member.color} size="xs" />
                  {firstName(member.name)}
                </button>
              );
            })}
            {!isIncome ? (
              <button
                type="button"
                onClick={() => setPaidBy("joint")}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-[12px] font-medium transition-all",
                  paidBy === "joint"
                    ? "border-white/[0.18] bg-white/[0.07] text-white"
                    : "border-white/[0.07] bg-white/[0.02] text-muted hover:text-white",
                )}
              >
                <JointAvatar size="xs" />
                Joint
              </button>
            ) : null}
          </div>
          {state.fieldErrors?.paidBy ? (
            <p className="mt-1.5 text-[11.5px] text-red-300">{state.fieldErrors.paidBy}</p>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Transaction date" htmlFor="confirm-date" error={state.fieldErrors?.date}>
            <Input
              id="confirm-date"
              name="date"
              type="date"
              defaultValue={todayISO()}
              required
              hasError={Boolean(state.fieldErrors?.date)}
              className="[color-scheme:dark]"
            />
          </Field>
          <Field label="Note (optional)" htmlFor="confirm-notes" error={state.fieldErrors?.notes}>
            <div className="relative">
              <StickyNote
                size={14}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/60"
              />
              <Input
                id="confirm-notes"
                name="notes"
                defaultValue={bill.notes ?? ""}
                placeholder="Anything to remember?"
                maxLength={300}
                className="pl-9"
              />
            </div>
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
