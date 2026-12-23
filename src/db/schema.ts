import { relations } from 'drizzle-orm';
import {
  bigint,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Treasury Officer'),
  role: text('role').notNull().default('Treasury Admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bankAccounts = pgTable('bank_accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  accountNumber: text('account_number').notNull().unique(),
  routingNumber: text('routing_number').notNull().default('021000021'),
  iban: text('iban').notNull(),
  accountName: text('account_name').notNull(),
  accountType: text('account_type').notNull(), // Checking | Treasury Savings | Escrow | Payroll
  currency: text('currency').notNull().default('USD'),
  balanceCents: bigint('balance_cents', { mode: 'number' }).notNull().default(0),
  dailyLimitCents: bigint('daily_limit_cents', { mode: 'number' }).notNull().default(25000000),
  status: text('status').notNull().default('Active'), // Active | Frozen | Closed
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  referenceId: text('reference_id').notNull().unique(),
  accountId: integer('account_id')
    .references(() => bankAccounts.id, { onDelete: 'cascade' })
    .notNull(),
  counterpartyName: text('counterparty_name').notNull(),
  counterpartyAccount: text('counterparty_account').notNull(),
  txType: text('tx_type').notNull(), // Wire Transfer | Internal Transfer | ACH Deposit | Payroll Batch | FX Settlement | Loan Repayment
  direction: text('direction').notNull(), // IN | OUT
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  balanceAfterCents: bigint('balance_after_cents', { mode: 'number' }).notNull(),
  category: text('category').notNull().default('Operations'),
  status: text('status').notNull().default('Settled'), // Settled | Pending | Failed
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const beneficiaries = pgTable('beneficiaries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: text('account_number').notNull(),
  routingCode: text('routing_code').notNull(),
  country: text('country').notNull().default('United States'),
  currency: text('currency').notNull().default('USD'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const corporateCards = pgTable('corporate_cards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: integer('account_id')
    .references(() => bankAccounts.id, { onDelete: 'cascade' })
    .notNull(),
  cardHolder: text('card_holder').notNull(),
  department: text('department').notNull().default('Corporate Treasury'),
  lastFour: text('last_four').notNull(),
  network: text('network').notNull().default('Visa Commercial'),
  monthlyLimitCents: bigint('monthly_limit_cents', { mode: 'number' }).notNull().default(5000000),
  spentCents: bigint('spent_cents', { mode: 'number' }).notNull().default(0),
  expiry: text('expiry').notNull(),
  status: text('status').notNull().default('Active'), // Active | Frozen
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const loanFacilities = pgTable('loan_facilities', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  facilityCode: text('facility_code').notNull().unique(),
  facilityName: text('facility_name').notNull(),
  principalCents: bigint('principal_cents', { mode: 'number' }).notNull(),
  outstandingCents: bigint('outstanding_cents', { mode: 'number' }).notNull(),
  interestRateBps: integer('interest_rate_bps').notNull(), // e.g. 525 = 5.25% APR
  termMonths: integer('term_months').notNull(),
  monthlyPaymentCents: bigint('monthly_payment_cents', { mode: 'number' }).notNull(),
  nextPaymentDate: text('next_payment_date').notNull(),
  status: text('status').notNull().default('Active'), // Active | Paid Off
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(bankAccounts),
  beneficiaries: many(beneficiaries),
  cards: many(corporateCards),
  loans: many(loanFacilities),
  auditLogs: many(auditLogs),
}));

export const bankAccountsRelations = relations(bankAccounts, ({ one, many }) => ({
  owner: one(users, {
    fields: [bankAccounts.userId],
    references: [users.id],
  }),
  transactions: many(transactions),
  cards: many(corporateCards),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  account: one(bankAccounts, {
    fields: [transactions.accountId],
    references: [bankAccounts.id],
  }),
}));

export const corporateCardsRelations = relations(corporateCards, ({ one }) => ({
  owner: one(users, {
    fields: [corporateCards.userId],
    references: [users.id],
  }),
  account: one(bankAccounts, {
    fields: [corporateCards.accountId],
    references: [bankAccounts.id],
  }),
}));
