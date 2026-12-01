import { type Filter, ObjectId } from "mongodb";
import { getCollections } from "./db";
import { monthRange } from "./dates";
import { addDays, projectOccurrences } from "./recurrence";
import type {
  Budget,
  BudgetDoc,
  PublicUser,
  RecurringRule,
  RecurringRuleDoc,
  Transaction,
  TransactionDoc,
  TxType,
  UpcomingBill,
} from "./types";

function serializeTransaction(doc: TransactionDoc): Transaction {
  return {
    id: doc._id.toString(),
    description: doc.description,
    amount: doc.amount,
    type: doc.type,
    category: doc.category,
    paidBy: doc.paidBy === "joint" ? "joint" : doc.paidBy.toString(),
    createdBy: doc.createdBy.toString(),
    date: doc.date,
    notes: doc.notes,
    source: doc.source,
    recurringId: doc.recurringId?.toString(),
    recurringDueDate: doc.recurringDueDate,
    createdAt: doc.createdAt.toISOString(),
  };
}

function serializeBudget(doc: BudgetDoc): Budget {
  return {
    id: doc._id.toString(),
    category: doc.category,
    amount: doc.amount,
  };
}

function serializeRecurringRule(doc: RecurringRuleDoc): RecurringRule {
  return {
    id: doc._id.toString(),
    description: doc.description,
    amount: doc.amount,
    type: doc.type,
    category: doc.category,
    paidBy: doc.paidBy === "joint" ? "joint" : doc.paidBy.toString(),
    notes: doc.notes,
    frequency: doc.frequency,
    startDate: doc.startDate,
    endDate: doc.endDate,
    nextOccurrenceIndex: doc.nextOccurrenceIndex,
    nextDueDate: doc.nextDueDate,
    autoPost: doc.autoPost,
    isActive: doc.isActive,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type TransactionFilters = {
  category?: string;
  paidBy?: string;
  type?: TxType;
  query?: string;
};

function objectId(value: string | ObjectId): ObjectId {
  return typeof value === "string" ? new ObjectId(value) : value;
}

export async function getTransactionsForMonth(
  householdId: string | ObjectId,
  month: string,
  filters: TransactionFilters = {},
): Promise<Transaction[]> {
  const { transactions } = await getCollections();
  const { start, end } = monthRange(month);

  const filter: Filter<TransactionDoc> = {
    householdId: objectId(householdId),
    date: { $gte: start, $lte: end },
  };

  if (filters.category) filter.category = filters.category;
  if (filters.type) filter.type = filters.type;
  if (filters.paidBy) {
    filter.paidBy = filters.paidBy === "joint" ? "joint" : new ObjectId(filters.paidBy);
  }
  if (filters.query) {
    filter.description = { $regex: escapeRegex(filters.query.trim()), $options: "i" };
  }

  const docs = await transactions
    .find(filter)
    .sort({ date: -1, createdAt: -1 })
    .limit(500)
    .toArray();

  return docs.map(serializeTransaction);
}

export async function getTransactionsForRange(
  householdId: string | ObjectId,
  start: string,
  end: string,
): Promise<Transaction[]> {
  const { transactions } = await getCollections();
  const docs = await transactions
    .find({ householdId: objectId(householdId), date: { $gte: start, $lte: end } })
    .sort({ date: 1, createdAt: 1 })
    .limit(5000)
    .toArray();
  return docs.map(serializeTransaction);
}

export async function getBudgets(householdId: string | ObjectId): Promise<Budget[]> {
  const { budgets } = await getCollections();
  const docs = await budgets.find({ householdId: objectId(householdId) }).sort({ amount: -1 }).toArray();
  return docs.map(serializeBudget);
}

export async function getRecurringRules(householdId: string | ObjectId): Promise<RecurringRule[]> {
  const { recurringRules } = await getCollections();
  const docs = await recurringRules
    .find({ householdId: objectId(householdId) })
    .sort({ isActive: -1, nextDueDate: 1, createdAt: -1 })
    .toArray();
  return docs.map(serializeRecurringRule);
}

export async function getRecurringRule(
  householdId: string | ObjectId,
  ruleId: string,
): Promise<RecurringRule | null> {
  if (!ObjectId.isValid(ruleId)) return null;
  const { recurringRules } = await getCollections();
  const doc = await recurringRules.findOne({
    _id: new ObjectId(ruleId),
    householdId: objectId(householdId),
  });
  return doc ? serializeRecurringRule(doc) : null;
}

/**
 * Active rules projected from their next open occurrence through the window.
 * Overdue review-mode occurrences stay in the list until they are confirmed or skipped.
 */
export async function getUpcomingBills(
  householdId: string | ObjectId,
  today: string,
  days = 30,
): Promise<UpcomingBill[]> {
  const endDate = addDays(today, days);
  const rules = await getRecurringRules(householdId);
  const bills: UpcomingBill[] = [];

  for (const rule of rules) {
    if (!rule.isActive) continue;
    if (rule.endDate && rule.nextDueDate > rule.endDate) continue;

    const occurrences = projectOccurrences(rule, today, endDate, {
      startIndex: rule.nextOccurrenceIndex,
      limit: 12,
    });

    for (const occurrence of occurrences) {
      bills.push({
        ruleId: rule.id,
        description: rule.description,
        amount: rule.amount,
        type: rule.type,
        category: rule.category,
        paidBy: rule.paidBy,
        notes: rule.notes,
        frequency: rule.frequency,
        autoPost: rule.autoPost,
        dueDate: occurrence.date,
        occurrenceIndex: occurrence.index,
      });
    }
  }

  return bills.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function memberName(members: PublicUser[], userId: string) {
  return members.find((member) => member.id === userId)?.name ?? "Former member";
}
