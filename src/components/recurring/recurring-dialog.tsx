"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  Plus,
  Repeat,
  StickyNote,
} from "lucide-react";
import { toast } from "sonner";
import { saveRecurringRule } from "@/app/actions/recurring";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Avatar, JointAvatar } from "@/components/ui/avatar";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input, Select, Spinner } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button";
import { idleState } from "@/lib/action-state";
import { EXPENSE_CATEGORIES, getCategory } from "@/lib/categories";
import { formatShortDate, todayISO } from "@/lib/dates";
import { currencySymbol, firstName } from "@/lib/format";
import {
  FREQUENCY_OPTIONS,
  frequencyFromKey,
  frequencyKey,
  previewOccurrences,
} from "@/lib/recurrence";
import type { PublicUser, RecurringFrequencyKey, RecurringRule, TxType } from "@/lib/types";
import { cn } from "@/lib/utils";

type RecurringDialogProps = {
  open: boolean;
  onClose: () => void;
  members: PublicUser[];
  currency: string;
  rule?: RecurringRule | null;
};

export function RecurringDialog(props: RecurringDialogProps) {
  if (!props.open) return null;
  return <RecurringDialogContent key={props.rule?.id ?? "new"} {...props} />;
}

function RecurringDialogContent({ onClose, members, currency, rule }: RecurringDialogProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveRecurringRule, idleState);
  const handled = useRef(false);
  const [type, setType] = useState<TxType>(rule?.type ?? "expense");
  const [category, setCategory] = useState(
    rule && rule.category !== "income" ? rule.category : "home",
  );
  const [paidBy, setPaidBy] = useState(
    rule?.paidBy === "joint" && rule.type === "income"
      ? members[0]?.id ?? "joint"
      : rule?.paidBy ?? members[0]?.id ?? "joint",
  );
  const [frequency, setFrequency] = useState<RecurringFrequencyKey>(
    rule ? frequencyKey(rule.frequency) ?? "monthly" : "monthly",
  );
  const [startDate, setStartDate] = useState(rule?.startDate ?? todayISO());
  const [endDate, setEndDate] = useState(rule?.endDate ?? "");
  const [autoPost, setAutoPost] = useState(rule?.autoPost ?? true);

  const isEdit = Boolean(rule);
  const symbol = currencySymbol(currency);

  useEffect(() => {
    if (state.status === "success" && !handled.current) {
      handled.current = true;
      toast.success(state.message ?? "Recurring item saved.");
      router.refresh();
      onClose();
    }
  }, [state, router, onClose]);

  function changeType(next: TxType) {
    setType(next);
    if (next === "income") {
      setCategory("income");
      setPaidBy((current) => (current === "joint" ? members[0]?.id ?? current : current));
    } else if (category === "income") {
      setCategory("home");
    }
  }

  const selectedCategory = getCategory(type === "income" ? "income" : category);

  const preview = useMemo(() => {
    const parsedFrequency = frequencyFromKey(frequency);
    if (!parsedFrequency || !startDate) return [];
    return previewOccurrences(
      { startDate, endDate: endDate || undefined, frequency: parsedFrequency },
      3,
      todayISO(),
    );
  }, [frequency, startDate, endDate]);

  return (
    <Dialog
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      title={isEdit ? "Edit recurring item" : "New recurring item"}
      description={
        isEdit
          ? "Changes apply to future bills. Transactions already in your ledger stay put."
          : "Rent, salary, subscriptions — set it once and it keeps itself up to date."
      }
      eyebrow={isEdit ? undefined : "Automate it"}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="hidden max-w-[170px] text-[10.5px] leading-relaxed text-muted/70 sm:block">
            {type === "income" ? "Money in" : "Money out"} · visible to both of you
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={pending} className={buttonClass("ghost", "md")}>
              Cancel
            </button>
            <button
              type="submit"
              form="recurring-dialog-form"
              disabled={pending}
              className={buttonClass("primary", "md", "min-w-[132px]")}
            >
              {pending ? <Spinner /> : null}
              {pending ? "Saving…" : isEdit ? "Save changes" : "Add recurring"}
            </button>
          </div>
        </div>
      }
    >
      <form id="recurring-dialog-form" action={formAction} className="space-y-5">
        {rule ? <input type="hidden" name="id" value={rule.id} /> : null}
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="category" value={type === "income" ? "income" : category} />
        <input type="hidden" name="paidBy" value={paidBy} />
        <input type="hidden" name="frequency" value={frequency} />
        <input type="hidden" name="autoPost" value={autoPost ? "true" : "false"} />

        {state.status === "error" && state.message ? <FormAlert>{state.message}</FormAlert> : null}

        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1">
          <button
            type="button"
            onClick={() => changeType("expense")}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-medium transition-all",
              type === "expense" ? "bg-coral/[0.13] text-coral" : "text-muted hover:text-white",
            )}
          >
            <ArrowUpRight size={14} /> Expense
          </button>
          <button
            type="button"
            onClick={() => changeType("income")}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-medium transition-all",
              type === "income" ? "bg-mint/[0.12] text-mint" : "text-muted hover:text-white",
            )}
          >
            <ArrowDownLeft size={14} /> Income
          </button>
        </div>

        <div>
          <label htmlFor="recurring-amount" className="mb-1.5 block text-[12px] font-medium text-[#B7BCC8]">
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
              id="recurring-amount"
              name="amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="0"
              defaultValue={rule?.amount ?? ""}
              required
              className="num h-16 w-full bg-transparent text-[34px] font-semibold tracking-tight text-white outline-none placeholder:text-muted/25"
            />
          </div>
          {state.fieldErrors?.amount ? (
            <p className="mt-1.5 text-[11.5px] text-red-300">{state.fieldErrors.amount}</p>
          ) : null}
        </div>

        <Field label="Description" htmlFor="recurring-description" error={state.fieldErrors?.description}>
          <Input
            id="recurring-description"
            name="description"
            placeholder={type === "income" ? "e.g. Monthly salary" : "e.g. Flat rent"}
            defaultValue={rule?.description ?? ""}
            maxLength={80}
            required
            hasError={Boolean(state.fieldErrors?.description)}
          />
        </Field>

        {type === "expense" ? (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#B7BCC8]">Category</span>
              <span className="text-[11px]" style={{ color: selectedCategory.color }}>
                {selectedCategory.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {EXPENSE_CATEGORIES.map((option) => {
                const active = category === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setCategory(option.id)}
                    aria-pressed={active}
                    className={cn(
                      "flex h-10 items-center gap-2 rounded-xl border px-2.5 text-left text-[11.5px] font-medium transition-all",
                      active
                        ? "border-brand/35 bg-brand/[0.075] text-white"
                        : "border-white/[0.06] bg-white/[0.02] text-muted hover:border-white/[0.12] hover:text-white",
                    )}
                  >
                    <CategoryIcon categoryId={option.id} size="sm" bare />
                    <span className="truncate">{option.shortLabel}</span>
                    {active ? <Check size={12} className="ml-auto shrink-0 text-brand" /> : null}
                  </button>
                );
              })}
            </div>
            {state.fieldErrors?.category ? (
              <p className="mt-1.5 text-[11.5px] text-red-300">{state.fieldErrors.category}</p>
            ) : null}
          </div>
        ) : null}

        <div>
          <span className="mb-2 block text-[12px] font-medium text-[#B7BCC8]">
            {type === "income" ? "Received by" : "Paid by"}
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
            {type === "expense" ? (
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
          <Field label="Repeats" htmlFor="recurring-frequency" error={state.fieldErrors?.frequency}>
            <Select
              id="recurring-frequency"
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as RecurringFrequencyKey)}
              hasError={Boolean(state.fieldErrors?.frequency)}
            >
              {FREQUENCY_OPTIONS.map((option) => (
                <option key={option.key} value={option.key} className="bg-[#14161b]">
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Starts" htmlFor="recurring-start" error={state.fieldErrors?.startDate}>
            <Input
              id="recurring-start"
              name="startDate"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              required
              hasError={Boolean(state.fieldErrors?.startDate)}
              className="[color-scheme:dark]"
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Ends (optional)"
            htmlFor="recurring-end"
            error={state.fieldErrors?.endDate}
            hint="Leave blank to keep it going."
          >
            <Input
              id="recurring-end"
              name="endDate"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              min={startDate}
              hasError={Boolean(state.fieldErrors?.endDate)}
              className="[color-scheme:dark]"
            />
          </Field>
          <Field label="Note (optional)" htmlFor="recurring-notes" error={state.fieldErrors?.notes}>
            <div className="relative">
              <StickyNote
                size={14}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/60"
              />
              <Input
                id="recurring-notes"
                name="notes"
                placeholder="Anything to remember?"
                defaultValue={rule?.notes ?? ""}
                maxLength={300}
                className="pl-9"
              />
            </div>
          </Field>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={autoPost}
          onClick={() => setAutoPost((current) => !current)}
          className="flex w-full items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-left transition-colors hover:border-white/[0.12]"
        >
          <span
            className={cn(
              "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
              autoPost ? "bg-brand" : "bg-white/15",
            )}
          >
            <span
              className={cn(
                "size-4 rounded-full bg-[#101408] shadow transition-transform",
                autoPost ? "translate-x-4" : "translate-x-0",
              )}
            />
          </span>
          <span className="min-w-0">
            <span className="block text-[12.5px] font-medium text-white">Auto-post when due</span>
            <span className="mt-1 block text-[11px] leading-relaxed text-muted">
              {autoPost
                ? "The transaction lands in your ledger automatically."
                : "We'll hold each bill until you confirm or skip it — good for variable utilities."}
            </span>
          </span>
        </button>

        {preview.length > 0 ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.018] px-3.5 py-3">
            <CalendarClock size={15} className="mt-0.5 shrink-0 text-brand/80" />
            <div className="min-w-0">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.13em] text-muted">Next dates</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-white/85">
                {preview.map((occurrence) => formatShortDate(occurrence.date)).join(" · ")}
              </p>
            </div>
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}

export function AddRecurringButton({
  members,
  currency,
  label = "New recurring",
  variant = "primary",
  size = "md",
  className,
}: {
  members: PublicUser[];
  currency: string;
  label?: string;
  variant?: "primary" | "secondary" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass(variant, size, className)}>
        {variant === "primary" ? <Plus size={16} /> : <Repeat size={15} />}
        {label}
      </button>
      <RecurringDialog
        open={open}
        onClose={() => setOpen(false)}
        members={members}
        currency={currency}
      />
    </>
  );
}
