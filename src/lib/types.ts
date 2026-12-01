import type { ObjectId } from "mongodb";

export type TxType = "expense" | "income";
export type PaidBy = ObjectId | "joint";
export type TransactionSource = "manual" | "import" | "recurring";
export type RecurrenceUnit = "week" | "month" | "year";

export type RecurringFrequency = {
  unit: RecurrenceUnit;
  interval: number;
};

export type RecurringFrequencyKey = "weekly" | "fortnightly" | "monthly" | "quarterly" | "yearly";

export type UserDoc = {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  householdId: ObjectId | null;
  color: string;
  createdAt: Date;
};

export type HouseholdDoc = {
  _id: ObjectId;
  name: string;
  inviteCode: string;
  currency: string;
  createdAt: Date;
};

export type TransactionDoc = {
  _id: ObjectId;
  householdId: ObjectId;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  paidBy: PaidBy;
  createdBy: ObjectId;
  date: string;
  notes?: string;
  source?: TransactionSource;
  recurringId?: ObjectId;
  recurringDueDate?: string;
  createdAt: Date;
};

export type BudgetDoc = {
  _id: ObjectId;
  householdId: ObjectId;
  category: string;
  amount: number;
  updatedAt: Date;
};

export type RecurringRuleDoc = {
  _id: ObjectId;
  householdId: ObjectId;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  paidBy: PaidBy;
  notes?: string;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
  nextOccurrenceIndex: number;
  nextDueDate: string;
  autoPost: boolean;
  isActive: boolean;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

// Serializable shapes passed to Client Components.

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  color: string;
  joinedAt: string;
};

export type PublicHousehold = {
  id: string;
  name: string;
  currency: string;
  inviteCode: string;
  createdAt: string;
};

export type Transaction = {
  id: string;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  paidBy: string; // member id or "joint"
  createdBy: string;
  date: string;
  notes?: string;
  source?: TransactionSource;
  recurringId?: string;
  recurringDueDate?: string;
  createdAt: string;
};

export type Budget = {
  id: string;
  category: string;
  amount: number;
};

export type RecurringRule = {
  id: string;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  paidBy: string; // member id or "joint"
  notes?: string;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
  nextOccurrenceIndex: number;
  nextDueDate: string;
  autoPost: boolean;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type UpcomingBill = {
  ruleId: string;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  paidBy: string;
  notes?: string;
  frequency: RecurringFrequency;
  autoPost: boolean;
  dueDate: string;
  occurrenceIndex: number;
};

export type ImportRow = {
  date: string;
  description: string;
  amount: number;
  type: TxType;
  category?: string;
  paidBy: string;
};

export type Viewer = {
  user: PublicUser;
  household: PublicHousehold | null;
  members: PublicUser[];
};

export type HouseholdViewer = Viewer & {
  household: PublicHousehold;
};
