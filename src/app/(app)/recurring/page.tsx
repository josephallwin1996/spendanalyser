import type { Metadata } from "next";
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Repeat } from "lucide-react";
import { PageHeading } from "@/components/app-shell/page-heading";
import { MetricCard } from "@/components/dashboard/metric-card";
import { AddRecurringButton } from "@/components/recurring/recurring-dialog";
import { RecurringView } from "@/components/recurring/recurring-view";
import { requireHousehold } from "@/lib/auth";
import { getRecurringRules, getUpcomingBills } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { monthlyEquivalent } from "@/lib/recurrence";

export const metadata: Metadata = {
  title: "Recurring",
};

export default async function RecurringPage() {
  const { household, members } = await requireHousehold();
  const today = todayISO();

  const [rules, upcoming] = await Promise.all([
    getRecurringRules(household.id),
    getUpcomingBills(household.id, today, 30),
  ]);

  const activeExpenses = rules.filter(
    (rule) => rule.isActive && rule.type === "expense",
  );
  const monthlyCommitted = activeExpenses.reduce(
    (sum, rule) => sum + monthlyEquivalent(rule.amount, rule.frequency),
    0,
  );
  const due = upcoming.filter((bill) => bill.dueDate <= today);
  const future = upcoming.filter((bill) => bill.dueDate > today);
  const outflow = future
    .filter((bill) => bill.type === "expense")
    .reduce((sum, bill) => sum + bill.amount, 0);
  const inflow = future
    .filter((bill) => bill.type === "income")
    .reduce((sum, bill) => sum + bill.amount, 0);
  const paused = rules.filter((rule) => !rule.isActive).length;

  return (
    <div>
      <PageHeading
        eyebrow="Autopilot"
        title="Recurring"
        description="Rent, salary, subscriptions and bills — schedule them once and keep the month in sync."
        actions={
          <AddRecurringButton
            members={members}
            currency={household.currency}
            label="New recurring"
          />
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          className="animate-rise"
          label="Committed each month"
          value={formatMoney(monthlyCommitted, household.currency)}
          icon={Repeat}
          color="#CDF56B"
          glow
          footer={
            <span>
              {activeExpenses.length} active expense {activeExpenses.length === 1 ? "rule" : "rules"}
              {paused > 0 ? ` · ${paused} paused` : ""}
            </span>
          }
        />
        <MetricCard
          className="animate-rise stagger-1"
          label="Due now"
          value={String(due.length)}
          icon={CalendarClock}
          color="#FF8A70"
          footer={
            due.length > 0 ? (
              <span>Confirm, post or skip the occurrences below.</span>
            ) : (
              <span>Nothing waiting for you. Nice.</span>
            )
          }
        />
        <MetricCard
          className="animate-rise stagger-2"
          label="Out next 30 days"
          value={formatMoney(outflow, household.currency)}
          icon={ArrowUpRight}
          color="#FF8A70"
          footer={
            <span>
              {future.filter((bill) => bill.type === "expense").length} planned{" "}
              {future.filter((bill) => bill.type === "expense").length === 1 ? "payment" : "payments"}
            </span>
          }
        />
        <MetricCard
          className="animate-rise stagger-3"
          label="In next 30 days"
          value={inflow > 0 ? formatMoney(inflow, household.currency) : "—"}
          icon={ArrowDownLeft}
          color="#63E6C1"
          footer={
            <span>
              {inflow > 0
                ? `${future.filter((bill) => bill.type === "income").length} expected ${
                    future.filter((bill) => bill.type === "income").length === 1 ? "deposit" : "deposits"
                  }`
                : "Add recurring income to see it here."}
            </span>
          }
        />
      </div>

      <div className="mt-4">
        <RecurringView
          rules={rules}
          upcoming={upcoming}
          members={members}
          currency={household.currency}
        />
      </div>
    </div>
  );
}
