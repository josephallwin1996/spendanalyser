import { ObjectId } from "mongodb";
import { getCollections } from "./db";
import { todayISO } from "./dates";
import { isPastEnd, occurrenceAt } from "./recurrence";
import type { PaidBy, RecurringRuleDoc, TransactionDoc } from "./types";
import { isDuplicateKeyError } from "./validation";

export const MAX_CATCH_UP = 12;

export type PostRecurringOptions = {
  amount?: number;
  description?: string;
  date?: string;
  dueDate?: string;
  paidBy?: PaidBy;
  notes?: string;
  createdBy?: ObjectId;
};

/**
 * Inserts a transaction for one occurrence. The partial unique index on
 * (householdId, recurringId, recurringDueDate) makes this safe to retry.
 */
export async function postRecurringOccurrence(
  rule: RecurringRuleDoc,
  options: PostRecurringOptions = {},
): Promise<"inserted" | "duplicate"> {
  const { transactions } = await getCollections();
  const dueDate = options.dueDate ?? rule.nextDueDate;

  const transaction: TransactionDoc = {
    _id: new ObjectId(),
    householdId: rule.householdId,
    description: options.description ?? rule.description,
    amount: options.amount ?? rule.amount,
    type: rule.type,
    category: rule.category,
    paidBy: options.paidBy ?? rule.paidBy,
    createdBy: options.createdBy ?? rule.createdBy,
    date: options.date ?? dueDate,
    notes: options.notes ?? rule.notes,
    source: "recurring",
    recurringId: rule._id,
    recurringDueDate: dueDate,
    createdAt: new Date(),
  };

  try {
    await transactions.insertOne(transaction);
    return "inserted";
  } catch (error) {
    if (isDuplicateKeyError(error)) return "duplicate";
    throw error;
  }
}

export type AdvanceResult = {
  advanced: boolean;
  nextIndex: number;
  nextDate: string;
  finished: boolean;
};

/** Advances exactly one occurrence using a compare-and-set on the pointer. */
export async function advanceRuleOnce(rule: RecurringRuleDoc): Promise<AdvanceResult> {
  const { recurringRules } = await getCollections();
  const nextIndex = rule.nextOccurrenceIndex + 1;
  const nextDate = occurrenceAt(rule, nextIndex);
  const finished = isPastEnd(rule, nextDate);

  const result = await recurringRules.updateOne(
    {
      _id: rule._id,
      householdId: rule.householdId,
      isActive: true,
      nextOccurrenceIndex: rule.nextOccurrenceIndex,
      nextDueDate: rule.nextDueDate,
    },
    {
      $set: {
        nextOccurrenceIndex: nextIndex,
        nextDueDate: nextDate,
        isActive: !finished,
        updatedAt: new Date(),
      },
    },
  );

  return {
    advanced: result.modifiedCount === 1,
    nextIndex,
    nextDate,
    finished,
  };
}

export async function markRuleFinished(rule: RecurringRuleDoc): Promise<boolean> {
  const { recurringRules } = await getCollections();
  const result = await recurringRules.updateOne(
    { _id: rule._id, householdId: rule.householdId, isActive: true },
    { $set: { isActive: false, updatedAt: new Date() } },
  );
  return result.modifiedCount === 1;
}

export type RecurringSyncResult = {
  posted: number;
  advanced: number;
  finished: number;
  awaitingReview: number;
};

/** Posts due auto-pay rules for one household. Review-mode rules are left due. */
export async function syncHouseholdRecurring(
  householdId: ObjectId | string,
  today = todayISO(),
): Promise<RecurringSyncResult> {
  const { recurringRules } = await getCollections();
  const rules = await recurringRules
    .find({
      householdId: typeof householdId === "string" ? new ObjectId(householdId) : householdId,
      isActive: true,
      nextDueDate: { $lte: today },
    })
    .sort({ nextDueDate: 1 })
    .toArray();

  let posted = 0;
  let advanced = 0;
  let finished = 0;
  let awaitingReview = 0;

  for (const rule of rules) {
    let current = rule;

    for (let step = 0; step < MAX_CATCH_UP; step += 1) {
      if (isPastEnd(current, current.nextDueDate)) {
        if (await markRuleFinished(current)) finished += 1;
        break;
      }

      // Variable bills stay open until someone confirms or skips them.
      if (!current.autoPost) {
        awaitingReview += 1;
        break;
      }

      const insert = await postRecurringOccurrence(current);
      if (insert === "inserted") posted += 1;

      const next = await advanceRuleOnce(current);
      if (!next.advanced) break;
      advanced += 1;

      if (next.finished) {
        finished += 1;
        break;
      }

      current = {
        ...current,
        nextOccurrenceIndex: next.nextIndex,
        nextDueDate: next.nextDate,
      };

      if (current.nextDueDate > today) break;
    }
  }

  return { posted, advanced, finished, awaitingReview };
}

export type RecurringSyncAllResult = RecurringSyncResult & {
  households: number;
};

/** Cron entry point: syncs every household that has due rules. */
export async function syncAllHouseholdsRecurring(today = todayISO()): Promise<RecurringSyncAllResult> {
  const { recurringRules } = await getCollections();
  const householdIds = await recurringRules.distinct("householdId", {
    isActive: true,
    nextDueDate: { $lte: today },
  });

  const totals: RecurringSyncAllResult = {
    households: householdIds.length,
    posted: 0,
    advanced: 0,
    finished: 0,
    awaitingReview: 0,
  };

  for (const householdId of householdIds) {
    const result = await syncHouseholdRecurring(householdId, today);
    totals.posted += result.posted;
    totals.advanced += result.advanced;
    totals.finished += result.finished;
    totals.awaitingReview += result.awaitingReview;
  }

  return totals;
}
