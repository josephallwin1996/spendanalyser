"use server";

import { ObjectId } from "mongodb";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { errorState, successState } from "@/lib/action-state";
import { requireHousehold } from "@/lib/auth";
import { resolveCategory } from "@/lib/categories";
import { getCollections } from "@/lib/db";
import { isValidISODate, todayISO } from "@/lib/dates";
import {
  firstIndexOnOrAfter,
  frequencyFromKey,
  isRuleFinished,
  occurrenceAt,
} from "@/lib/recurrence";
import { advanceRuleOnce, postRecurringOccurrence, syncHouseholdRecurring } from "@/lib/recurring";
import { revalidateApp } from "@/lib/revalidate";
import type { PaidBy, RecurringRuleDoc } from "@/lib/types";
import { formString, validationErrors } from "@/lib/validation";

const MAX_AMOUNT = 10_000_000;
const MAX_RULES = 100;

const dateField = z
  .string()
  .refine(isValidISODate, "Enter a valid date.")
  .refine((value) => value >= "2000-01-01" && value <= "2100-12-31", "Enter a valid date.");

const ruleSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["expense", "income"]),
  amount: z.coerce
    .number()
    .positive("Enter an amount greater than zero.")
    .max(MAX_AMOUNT, "That amount is too large."),
  description: z
    .string()
    .trim()
    .min(1, "Add a short description.")
    .max(80, "Keep the description under 80 characters."),
  category: z.string().optional(),
  paidBy: z.string().min(1, "Choose who pays this."),
  frequency: z.enum(["weekly", "fortnightly", "monthly", "quarterly", "yearly"]),
  startDate: dateField,
  endDate: dateField.optional(),
  autoPost: z.enum(["true", "false"]).default("true"),
  notes: z.string().trim().max(300, "Keep notes under 300 characters.").optional(),
});

const confirmSchema = z.object({
  ruleId: z.string().min(1),
  dueDate: dateField,
  amount: z.coerce
    .number()
    .positive("Enter an amount greater than zero.")
    .max(MAX_AMOUNT, "That amount is too large."),
  description: z
    .string()
    .trim()
    .min(1, "Add a short description.")
    .max(80, "Keep the description under 80 characters."),
  date: dateField,
  paidBy: z.string().min(1, "Choose who paid."),
  notes: z.string().trim().max(300, "Keep notes under 300 characters.").optional(),
});

function parseRuleForm(formData: FormData) {
  return ruleSchema.safeParse({
    id: formString(formData, "id") || undefined,
    type: formString(formData, "type") || "expense",
    amount: formString(formData, "amount"),
    description: formString(formData, "description"),
    category: formString(formData, "category"),
    paidBy: formString(formData, "paidBy"),
    frequency: formString(formData, "frequency") || "monthly",
    startDate: formString(formData, "startDate"),
    endDate: formString(formData, "endDate") || undefined,
    autoPost: formString(formData, "autoPost") || "true",
    notes: formString(formData, "notes") || undefined,
  });
}

function payerFor(paidBy: string, type: "expense" | "income", memberIds: Set<string>): PaidBy | null {
  if (paidBy === "joint") return type === "income" ? null : "joint";
  return memberIds.has(paidBy) ? new ObjectId(paidBy) : null;
}

function ruleSchedule(
  startDate: string,
  endDate: string | undefined,
  frequency: NonNullable<ReturnType<typeof frequencyFromKey>>,
) {
  return { startDate, endDate, frequency };
}

export async function saveRecurringRule(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await requireHousehold();
  const parsed = parseRuleForm(formData);
  if (!parsed.success) return validationErrors(parsed.error);

  const memberIds = new Set(viewer.members.map((member) => member.id));
  const paidBy = payerFor(parsed.data.paidBy, parsed.data.type, memberIds);
  if (!paidBy) {
    return errorState(
      parsed.data.type === "income"
        ? "Income needs to belong to one of you."
        : "Choose who pays from your household.",
      {
        paidBy:
          parsed.data.type === "income" && parsed.data.paidBy === "joint"
            ? "Choose who received this income."
            : "Choose a valid member.",
      },
    );
  }

  const category = resolveCategory(parsed.data.category, parsed.data.type);
  if (parsed.data.type === "expense" && category === "income") {
    return errorState("Choose a category.", { category: "Choose a valid category." });
  }
  if (parsed.data.type === "income" && category !== "income") {
    return errorState("Choose a valid income category.", { category: "Choose a valid category." });
  }

  if (parsed.data.endDate && parsed.data.endDate < parsed.data.startDate) {
    return errorState("The end date can't be before the start date.", {
      endDate: "Pick a date after the start date.",
    });
  }

  const frequency = frequencyFromKey(parsed.data.frequency);
  if (!frequency) return errorState("Choose how often this repeats.", { frequency: "Choose a frequency." });

  const today = todayISO();
  if (parsed.data.endDate && parsed.data.endDate < today) {
    return errorState("That end date is already in the past. Pick a later date.", {
      endDate: "Pick a date from today onwards.",
    });
  }

  const schedule = ruleSchedule(parsed.data.startDate, parsed.data.endDate, frequency);
  const nextOccurrenceIndex = firstIndexOnOrAfter(schedule, today);
  const nextDueDate = occurrenceAt(schedule, nextOccurrenceIndex);

  if (parsed.data.endDate && nextDueDate > parsed.data.endDate) {
    return errorState("The next occurrence would fall after the end date.", {
      endDate: "Pick a later end date.",
    });
  }

  const { recurringRules } = await getCollections();
  const householdId = new ObjectId(viewer.household.id);
  const amount = Math.round(parsed.data.amount * 100) / 100;
  const now = new Date();
  const autoPost = parsed.data.autoPost === "true";
  const notes = parsed.data.notes?.trim() || undefined;

  if (parsed.data.id) {
    if (!ObjectId.isValid(parsed.data.id)) return errorState("That recurring item could not be found.");

    const existing = await recurringRules.findOne({
      _id: new ObjectId(parsed.data.id),
      householdId,
    });
    if (!existing) return errorState("That recurring item could not be found.");

    const wasFinished = isRuleFinished(existing);
    const reactivate = wasFinished && (!parsed.data.endDate || nextDueDate <= parsed.data.endDate);

    const result = await recurringRules.updateOne(
      { _id: existing._id, householdId },
      {
        $set: {
          description: parsed.data.description,
          amount,
          type: parsed.data.type,
          category,
          paidBy,
          notes,
          frequency,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
          nextOccurrenceIndex,
          nextDueDate,
          autoPost,
          isActive: reactivate ? true : existing.isActive,
          updatedAt: now,
        },
      },
    );

    if (result.matchedCount === 0) return errorState("That recurring item could not be found.");
    revalidateApp();
    return successState("Recurring item updated.");
  }

  const ruleCount = await recurringRules.countDocuments({ householdId });
  if (ruleCount >= MAX_RULES) {
    return errorState(`You can have up to ${MAX_RULES} recurring items. Delete one to make room.`);
  }

  const rule: RecurringRuleDoc = {
    _id: new ObjectId(),
    householdId,
    description: parsed.data.description,
    amount,
    type: parsed.data.type,
    category,
    paidBy,
    notes,
    frequency,
    startDate: parsed.data.startDate,
    endDate: parsed.data.endDate,
    nextOccurrenceIndex,
    nextDueDate,
    autoPost,
    isActive: true,
    createdBy: new ObjectId(viewer.user.id),
    createdAt: now,
    updatedAt: now,
  };

  await recurringRules.insertOne(rule);
  revalidateApp();
  return successState("Recurring item added.");
}

export async function setRecurringRuleActive(id: string, active: boolean): Promise<ActionState> {
  const viewer = await requireHousehold();
  if (!ObjectId.isValid(id)) return errorState("That recurring item could not be found.");

  const { recurringRules } = await getCollections();
  const householdId = new ObjectId(viewer.household.id);
  const rule = await recurringRules.findOne({ _id: new ObjectId(id), householdId });
  if (!rule) return errorState("That recurring item could not be found.");

  if (!active) {
    await recurringRules.updateOne(
      { _id: rule._id, householdId },
      { $set: { isActive: false, updatedAt: new Date() } },
    );
    revalidateApp();
    return successState("Recurring item paused.");
  }

  const today = todayISO();
  const nextOccurrenceIndex = firstIndexOnOrAfter(rule, today);
  const nextDueDate = occurrenceAt(rule, nextOccurrenceIndex);
  if (rule.endDate && nextDueDate > rule.endDate) {
    return errorState("This recurring item has ended. Edit the end date to bring it back.");
  }

  await recurringRules.updateOne(
    { _id: rule._id, householdId },
    {
      $set: {
        isActive: true,
        nextOccurrenceIndex,
        nextDueDate,
        updatedAt: new Date(),
      },
    },
  );
  revalidateApp();
  return successState("Recurring item resumed from the next occurrence.");
}

export async function deleteRecurringRule(id: string): Promise<ActionState> {
  const viewer = await requireHousehold();
  if (!ObjectId.isValid(id)) return errorState("That recurring item could not be found.");

  const { recurringRules } = await getCollections();
  const result = await recurringRules.deleteOne({
    _id: new ObjectId(id),
    householdId: new ObjectId(viewer.household.id),
  });

  if (result.deletedCount === 0) return errorState("That recurring item could not be found.");
  revalidateApp();
  return successState("Recurring item deleted. Past transactions stay in your ledger.");
}

export async function confirmRecurringBill(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await requireHousehold();
  const parsed = confirmSchema.safeParse({
    ruleId: formString(formData, "ruleId"),
    dueDate: formString(formData, "dueDate"),
    amount: formString(formData, "amount"),
    description: formString(formData, "description"),
    date: formString(formData, "date"),
    paidBy: formString(formData, "paidBy"),
    notes: formString(formData, "notes") || undefined,
  });
  if (!parsed.success) return validationErrors(parsed.error);
  if (!ObjectId.isValid(parsed.data.ruleId)) return errorState("That bill could not be found.");

  const { recurringRules } = await getCollections();
  const householdId = new ObjectId(viewer.household.id);
  const rule = await recurringRules.findOne({
    _id: new ObjectId(parsed.data.ruleId),
    householdId,
  });

  if (!rule || !rule.isActive) return errorState("That recurring item is no longer active.");
  if (parsed.data.dueDate > todayISO()) return errorState("This bill isn't due yet.");
  if (rule.nextDueDate !== parsed.data.dueDate) {
    return errorState("That occurrence has already been handled. Refresh to see the next one.");
  }

  const memberIds = new Set(viewer.members.map((member) => member.id));
  const paidBy = payerFor(parsed.data.paidBy, rule.type, memberIds);
  if (!paidBy) {
    return errorState(
      rule.type === "income" ? "Income needs to belong to one of you." : "Choose who paid from your household.",
      { paidBy: "Choose a valid member." },
    );
  }

  const note = parsed.data.notes?.trim() || undefined;

  const insert = await postRecurringOccurrence(rule, {
    dueDate: parsed.data.dueDate,
    amount: Math.round(parsed.data.amount * 100) / 100,
    description: parsed.data.description,
    date: parsed.data.date,
    paidBy,
    notes: note,
    createdBy: new ObjectId(viewer.user.id),
  });

  await advanceRuleOnce(rule);
  revalidateApp();

  return successState(insert === "duplicate" ? "This bill was already added." : "Bill added to your ledger.");
}

export async function skipRecurringBill(id: string, dueDate: string): Promise<ActionState> {
  const viewer = await requireHousehold();
  if (!ObjectId.isValid(id) || !isValidISODate(dueDate)) {
    return errorState("That bill could not be found.");
  }

  const { recurringRules } = await getCollections();
  const householdId = new ObjectId(viewer.household.id);
  const rule = await recurringRules.findOne({ _id: new ObjectId(id), householdId });
  if (!rule || !rule.isActive) return errorState("That recurring item is no longer active.");
  if (rule.nextDueDate !== dueDate) {
    return errorState("That occurrence has already been handled. Refresh to see the next one.");
  }

  const advance = await advanceRuleOnce(rule);
  if (!advance.advanced) {
    return errorState("That occurrence has already been handled. Refresh to see the next one.");
  }

  revalidateApp();
  return successState(advance.finished ? "Skipped. That was the last occurrence." : "Bill skipped.");
}

export type RecurringSyncActionResult = {
  posted: number;
  awaitingReview: number;
};

/** Called by the app shell to catch up on auto-pay rules when the app opens. */
export async function syncRecurring(): Promise<RecurringSyncActionResult> {
  const viewer = await requireHousehold();
  const result = await syncHouseholdRecurring(viewer.household.id);
  if (result.posted > 0) revalidateApp();
  return { posted: result.posted, awaitingReview: result.awaitingReview };
}
