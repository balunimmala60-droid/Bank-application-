import crypto from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  bankAccounts,
  beneficiaries,
  corporateCards,
  loanFacilities,
  transactions,
  users,
} from './schema.ts';

export class BankingDomainError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'BankingDomainError';
    this.statusCode = statusCode;
  }
}

function generateAccountNumber(): string {
  const partA = String(crypto.randomInt(1000, 9999));
  const partB = String(crypto.randomInt(1000, 9999));
  const partC = String(crypto.randomInt(1000, 9999));
  return `84${partA}${partB}${partC}`.slice(0, 12);
}

function generateIban(accountNumber: string): string {
  const check = String(crypto.randomInt(10, 99));
  return `US${check}MRDN021000021${accountNumber}`;
}

function generateReferenceId(prefix: string): string {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `${prefix}-${datePart}-${suffix}`;
}

function generateCardLastFour(): string {
  return String(crypto.randomInt(1000, 9999));
}

function wrapDbError(error: unknown, context: string): never {
  if (error instanceof BankingDomainError) {
    throw error;
  }
  console.error(`Database operation failed [${context}]:`, error);
  throw new Error('Unable to complete banking request. Please try again shortly.', {
    cause: error,
  });
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeName = (displayName || email.split('@')[0] || 'Treasury Officer').slice(0, 80);
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: safeName, role: 'Treasury Admin' })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError(error, 'getOrCreateUser');
  }
}

async function seedStarterWorkspaceIfEmpty(userId: number, displayName: string) {
  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: bankAccounts.id })
      .from(bankAccounts)
      .where(eq(bankAccounts.userId, userId))
      .limit(1);

    if (existing.length > 0) {
      return;
    }

    const opNum = generateAccountNumber();
    const resNum = generateAccountNumber();
    const payNum = generateAccountNumber();

    const insertedAccounts = await tx
      .insert(bankAccounts)
      .values([
        {
          userId,
          accountNumber: opNum,
          routingNumber: '021000021',
          iban: generateIban(opNum),
          accountName: 'Primary Operating Checking',
          accountType: 'Checking',
          currency: 'USD',
          balanceCents: 148250000, // $1,482,500.00
          dailyLimitCents: 50000000,
          status: 'Active',
        },
        {
          userId,
          accountNumber: resNum,
          routingNumber: '021000021',
          iban: generateIban(resNum),
          accountName: 'High-Yield Treasury Reserve',
          accountType: 'Treasury Savings',
          currency: 'USD',
          balanceCents: 425000000, // $4,250,000.00
          dailyLimitCents: 100000000,
          status: 'Active',
        },
        {
          userId,
          accountNumber: payNum,
          routingNumber: '021000021',
          iban: generateIban(payNum),
          accountName: 'Global Payroll Escrow',
          accountType: 'Payroll',
          currency: 'USD',
          balanceCents: 61840000, // $618,400.00
          dailyLimitCents: 35000000,
          status: 'Active',
        },
      ])
      .returning();

    const [operating, reserve, payroll] = insertedAccounts;
    const now = Date.now();
    const day = 86400000;

    await tx.insert(transactions).values([
      {
        referenceId: generateReferenceId('ACH'),
        accountId: operating.id,
        counterpartyName: 'Northstar Logistics Group',
        counterpartyAccount: '****7821',
        txType: 'ACH Deposit',
        direction: 'IN',
        amountCents: 32500000,
        balanceAfterCents: 148250000,
        category: 'Client Revenue',
        status: 'Settled',
        description: 'Q4 enterprise freight settlement — Invoice #INV-90412',
        createdAt: new Date(now - 1 * day),
      },
      {
        referenceId: generateReferenceId('WIR'),
        accountId: operating.id,
        counterpartyName: 'CloudScale Infrastructure Inc.',
        counterpartyAccount: '****3319',
        txType: 'Wire Transfer',
        direction: 'OUT',
        amountCents: 8420000,
        balanceAfterCents: 115750000,
        category: 'Infrastructure',
        status: 'Settled',
        description: 'Annual reserved compute commitment renewal',
        createdAt: new Date(now - 3 * day),
      },
      {
        referenceId: generateReferenceId('INT'),
        accountId: reserve.id,
        counterpartyName: 'Primary Operating Checking',
        counterpartyAccount: opNum,
        txType: 'Internal Transfer',
        direction: 'IN',
        amountCents: 50000000,
        balanceAfterCents: 425000000,
        category: 'Liquidity Sweep',
        status: 'Settled',
        description: 'Automated overnight treasury liquidity sweep',
        createdAt: new Date(now - 5 * day),
      },
      {
        referenceId: generateReferenceId('PAY'),
        accountId: payroll.id,
        counterpartyName: 'Meridian Payroll Clearing',
        counterpartyAccount: '****9012',
        txType: 'Payroll Batch',
        direction: 'OUT',
        amountCents: 21450000,
        balanceAfterCents: 61840000,
        category: 'Payroll',
        status: 'Settled',
        description: 'Bi-weekly global engineering and operations payroll',
        createdAt: new Date(now - 7 * day),
      },
      {
        referenceId: generateReferenceId('ACH'),
        accountId: operating.id,
        counterpartyName: 'Helios Medical Systems',
        counterpartyAccount: '****5504',
        txType: 'ACH Deposit',
        direction: 'IN',
        amountCents: 19840000,
        balanceAfterCents: 124170000,
        category: 'Client Revenue',
        status: 'Settled',
        description: 'Enterprise licensing milestone payment',
        createdAt: new Date(now - 10 * day),
      },
      {
        referenceId: generateReferenceId('FX'),
        accountId: operating.id,
        counterpartyName: 'Kessler Industrial GmbH',
        counterpartyAccount: 'DE89****4100',
        txType: 'FX Settlement',
        direction: 'OUT',
        amountCents: 6180000,
        balanceAfterCents: 104330000,
        category: 'Vendor Settlement',
        status: 'Settled',
        description: 'EUR supplier hardware settlement at 1.0842 spot',
        createdAt: new Date(now - 14 * day),
      },
      {
        referenceId: generateReferenceId('LN'),
        accountId: operating.id,
        counterpartyName: 'Meridian Credit Desk',
        counterpartyAccount: 'FAC-2025-019',
        txType: 'Loan Repayment',
        direction: 'OUT',
        amountCents: 4650000,
        balanceAfterCents: 110510000,
        category: 'Debt Service',
        status: 'Settled',
        description: 'Scheduled principal and interest installment',
        createdAt: new Date(now - 18 * day),
      },
      {
        referenceId: generateReferenceId('YLD'),
        accountId: reserve.id,
        counterpartyName: 'Meridian Treasury Yield',
        counterpartyAccount: 'TRSY-YIELD',
        txType: 'ACH Deposit',
        direction: 'IN',
        amountCents: 1580000,
        balanceAfterCents: 375000000,
        category: 'Interest Income',
        status: 'Settled',
        description: 'Monthly 4.65% APY commercial reserve distribution',
        createdAt: new Date(now - 22 * day),
      },
      {
        referenceId: generateReferenceId('WIR'),
        accountId: operating.id,
        counterpartyName: 'Pinnacle Legal LLP',
        counterpartyAccount: '****6610',
        txType: 'Wire Transfer',
        direction: 'OUT',
        amountCents: 3250000,
        balanceAfterCents: 115160000,
        category: 'Professional Services',
        status: 'Settled',
        description: 'Regulatory compliance and annual audit retainer',
        createdAt: new Date(now - 25 * day),
      },
      {
        referenceId: generateReferenceId('INT'),
        accountId: payroll.id,
        counterpartyName: 'Primary Operating Checking',
        counterpartyAccount: opNum,
        txType: 'Internal Transfer',
        direction: 'IN',
        amountCents: 30000000,
        balanceAfterCents: 83290000,
        category: 'Funding',
        status: 'Settled',
        description: 'Payroll escrow funding allocation',
        createdAt: new Date(now - 27 * day),
      },
    ]);

    await tx.insert(beneficiaries).values([
      {
        userId,
        name: 'CloudScale Infrastructure Inc.',
        bankName: 'JPMorgan Chase Commercial',
        accountNumber: '482910443319',
        routingCode: '021000021',
        country: 'United States',
        currency: 'USD',
      },
      {
        userId,
        name: 'Kessler Industrial GmbH',
        bankName: 'Deutsche Bank AG Frankfurt',
        accountNumber: 'DE89370400440532013000',
        routingCode: 'DEUTDEFF',
        country: 'Germany',
        currency: 'EUR',
      },
      {
        userId,
        name: 'Pinnacle Legal LLP',
        bankName: 'Citibank Institutional',
        accountNumber: '904122876610',
        routingCode: '021000089',
        country: 'United States',
        currency: 'USD',
      },
    ]);

    await tx.insert(corporateCards).values([
      {
        userId,
        accountId: operating.id,
        cardHolder: displayName,
        department: 'Executive Treasury',
        lastFour: '4821',
        network: 'Visa Commercial',
        monthlyLimitCents: 7500000,
        spentCents: 2845000,
        expiry: '09/29',
        status: 'Active',
      },
      {
        userId,
        accountId: operating.id,
        cardHolder: 'Cloud Operations Desk',
        department: 'Engineering Infrastructure',
        lastFour: '9104',
        network: 'Mastercard Corporate',
        monthlyLimitCents: 12000000,
        spentCents: 6412000,
        expiry: '11/28',
        status: 'Active',
      },
    ]);

    const code1 = `FAC-${crypto.randomInt(10000, 99999)}`;
    const code2 = `FAC-${crypto.randomInt(10000, 99999)}`;

    await tx.insert(loanFacilities).values([
      {
        userId,
        facilityCode: code1,
        facilityName: 'Revolving Working Capital Line',
        principalCents: 200000000,
        outstandingCents: 142500000,
        interestRateBps: 525,
        termMonths: 60,
        monthlyPaymentCents: 3800000,
        nextPaymentDate: '2027-01-15',
        status: 'Active',
      },
      {
        userId,
        facilityCode: code2,
        facilityName: 'Data Center Equipment Term Note',
        principalCents: 85000000,
        outstandingCents: 41200000,
        interestRateBps: 490,
        termMonths: 48,
        monthlyPaymentCents: 1950000,
        nextPaymentDate: '2027-01-20',
        status: 'Active',
      },
    ]);

    await tx.insert(auditLogs).values([
      {
        userId,
        action: 'WORKSPACE_PROVISIONED',
        entityType: 'Organization',
        entityId: String(userId),
        details: 'Initialized commercial treasury accounts, cards, credit facilities, and ledger.',
      },
      {
        userId,
        action: 'LIQUIDITY_SWEEP_EXECUTED',
        entityType: 'Account',
        entityId: reserve.accountNumber,
        details: 'Automated sweep of $500,000.00 to High-Yield Treasury Reserve settled.',
      },
    ]);
  });
}

export async function getDashboardData(uid: string, email: string, displayName?: string) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    await seedStarterWorkspaceIfEmpty(user.id, user.displayName);

    const accounts = await db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.userId, user.id))
      .orderBy(bankAccounts.id);

    const accountIds = accounts.map((a) => a.id);
    const accountMap = new Map(accounts.map((a) => [a.id, a]));

    const txRows = accountIds.length
      ? await db
          .select()
          .from(transactions)
          .where(inArray(transactions.accountId, accountIds))
          .orderBy(desc(transactions.createdAt), desc(transactions.id))
          .limit(200)
      : [];

    const enrichedTransactions = txRows.map((t) => {
      const acc = accountMap.get(t.accountId);
      return {
        ...t,
        accountName: acc?.accountName ?? 'Commercial Account',
        accountNumber: acc?.accountNumber ?? '',
      };
    });

    const beneficiaryRows = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.userId, user.id))
      .orderBy(desc(beneficiaries.createdAt));

    const cardRows = await db
      .select()
      .from(corporateCards)
      .where(eq(corporateCards.userId, user.id))
      .orderBy(corporateCards.id);

    const enrichedCards = cardRows.map((c) => ({
      ...c,
      accountName: accountMap.get(c.accountId)?.accountName ?? 'Primary Account',
    }));

    const loanRows = await db
      .select()
      .from(loanFacilities)
      .where(eq(loanFacilities.userId, user.id))
      .orderBy(loanFacilities.id);

    const auditRows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, user.id))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(100);

    const totalBalanceCents = accounts
      .filter((a) => a.status !== 'Closed')
      .reduce((sum, a) => sum + Number(a.balanceCents), 0);

    const totalDebtCents = loanRows
      .filter((l) => l.status === 'Active')
      .reduce((sum, l) => sum + Number(l.outstandingCents), 0);

    const thirtyDaysAgo = Date.now() - 30 * 86400000;
    const recentTx = txRows.filter((t) => new Date(t.createdAt).getTime() >= thirtyDaysAgo);

    const monthlyInflowCents = recentTx
      .filter((t) => t.direction === 'IN' && t.txType !== 'Internal Transfer')
      .reduce((sum, t) => sum + Number(t.amountCents), 0);

    const monthlyOutflowCents = recentTx
      .filter((t) => t.direction === 'OUT' && t.txType !== 'Internal Transfer')
      .reduce((sum, t) => sum + Number(t.amountCents), 0);

    return {
      user,
      accounts,
      transactions: enrichedTransactions,
      beneficiaries: beneficiaryRows,
      cards: enrichedCards,
      loans: loanRows,
      auditLogs: auditRows,
      summary: {
        totalBalanceCents,
        totalDebtCents,
        netPositionCents: totalBalanceCents - totalDebtCents,
        monthlyInflowCents,
        monthlyOutflowCents,
        activeAccountCount: accounts.filter((a) => a.status === 'Active').length,
        activeCardCount: cardRows.filter((c) => c.status === 'Active').length,
      },
    };
  } catch (error) {
    wrapDbError(error, 'getDashboardData');
  }
}

export async function createBankAccount(
  uid: string,
  email: string,
  input: {
    accountName: string;
    accountType: string;
    currency: string;
    dailyLimitCents: number;
    initialDepositCents: number;
  },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    return await db.transaction(async (tx) => {
      const accountNumber = generateAccountNumber();
      const [created] = await tx
        .insert(bankAccounts)
        .values({
          userId: user.id,
          accountNumber,
          routingNumber: '021000021',
          iban: generateIban(accountNumber),
          accountName: input.accountName,
          accountType: input.accountType,
          currency: input.currency,
          balanceCents: input.initialDepositCents,
          dailyLimitCents: input.dailyLimitCents,
          status: 'Active',
        })
        .returning();

      if (input.initialDepositCents > 0) {
        await tx.insert(transactions).values({
          referenceId: generateReferenceId('ACH'),
          accountId: created.id,
          counterpartyName: 'Opening Capital Allocation',
          counterpartyAccount: 'CAPITAL-DESK',
          txType: 'ACH Deposit',
          direction: 'IN',
          amountCents: input.initialDepositCents,
          balanceAfterCents: input.initialDepositCents,
          category: 'Capital',
          status: 'Settled',
          description: `Initial funding for ${input.accountName}`,
        });
      }

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: 'ACCOUNT_OPENED',
        entityType: 'Account',
        entityId: created.accountNumber,
        details: `Opened ${input.accountType} account "${input.accountName}" (${input.currency}).`,
      });

      return created;
    });
  } catch (error) {
    wrapDbError(error, 'createBankAccount');
  }
}

export async function updateBankAccount(
  uid: string,
  email: string,
  accountId: number,
  input: { status?: 'Active' | 'Frozen'; dailyLimitCents?: number },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(bankAccounts)
        .where(and(eq(bankAccounts.id, accountId), eq(bankAccounts.userId, user.id)))
        .for('update');

      if (!existing) {
        throw new BankingDomainError('Account not found.', 404);
      }

      const [updated] = await tx
        .update(bankAccounts)
        .set({
          ...(input.status ? { status: input.status } : {}),
          ...(input.dailyLimitCents !== undefined ? { dailyLimitCents: input.dailyLimitCents } : {}),
        })
        .where(eq(bankAccounts.id, existing.id))
        .returning();

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: input.status ? `ACCOUNT_${input.status.toUpperCase()}` : 'ACCOUNT_LIMIT_UPDATED',
        entityType: 'Account',
        entityId: updated.accountNumber,
        details: input.status
          ? `Changed account status to ${input.status}.`
          : `Updated daily transfer limit to $${(updated.dailyLimitCents / 100).toLocaleString('en-US')}.`,
      });

      return updated;
    });
  } catch (error) {
    wrapDbError(error, 'updateBankAccount');
  }
}

export async function executeTransfer(
  uid: string,
  email: string,
  input: {
    mode: 'internal' | 'wire' | 'deposit';
    fromAccountId: number;
    toAccountId?: number;
    counterpartyName?: string;
    counterpartyAccount?: string;
    amountCents: number;
    category: string;
    description: string;
  },
) {
  try {
    const user = await getOrCreateUser(uid, email);

    return await db.transaction(async (tx) => {
      if (input.mode === 'deposit') {
        const [target] = await tx
          .select()
          .from(bankAccounts)
          .where(and(eq(bankAccounts.id, input.fromAccountId), eq(bankAccounts.userId, user.id)))
          .for('update');

        if (!target) {
          throw new BankingDomainError('Target account not found.', 404);
        }
        if (target.status !== 'Active') {
          throw new BankingDomainError('Deposits are blocked on frozen accounts.', 409);
        }

        const newBalance = Number(target.balanceCents) + input.amountCents;
        await tx
          .update(bankAccounts)
          .set({ balanceCents: newBalance })
          .where(eq(bankAccounts.id, target.id));

        const refId = generateReferenceId('ACH');
        const [txRow] = await tx
          .insert(transactions)
          .values({
            referenceId: refId,
            accountId: target.id,
            counterpartyName: input.counterpartyName || 'External Treasury Deposit',
            counterpartyAccount: input.counterpartyAccount || 'CLEARING-FED',
            txType: 'ACH Deposit',
            direction: 'IN',
            amountCents: input.amountCents,
            balanceAfterCents: newBalance,
            category: input.category,
            status: 'Settled',
            description: input.description,
          })
          .returning();

        await tx.insert(auditLogs).values({
          userId: user.id,
          action: 'DEPOSIT_POSTED',
          entityType: 'Transaction',
          entityId: refId,
          details: `Deposited $${(input.amountCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} into ${target.accountName}.`,
        });

        return txRow;
      }

      if (input.mode === 'internal') {
        if (!input.toAccountId || input.toAccountId === input.fromAccountId) {
          throw new BankingDomainError('Select two distinct commercial accounts.', 400);
        }

        // Lock rows in deterministic ascending ID order to prevent deadlocks
        const sortedIds = [input.fromAccountId, input.toAccountId].sort((a, b) => a - b);
        const locked = await tx
          .select()
          .from(bankAccounts)
          .where(and(inArray(bankAccounts.id, sortedIds), eq(bankAccounts.userId, user.id)))
          .orderBy(bankAccounts.id)
          .for('update');

        const source = locked.find((a) => a.id === input.fromAccountId);
        const destination = locked.find((a) => a.id === input.toAccountId);

        if (!source || !destination) {
          throw new BankingDomainError('One or both accounts were not found.', 404);
        }
        if (source.status !== 'Active' || destination.status !== 'Active') {
          throw new BankingDomainError('Both accounts must be active for transfers.', 409);
        }
        if (input.amountCents > Number(source.dailyLimitCents)) {
          throw new BankingDomainError('Transfer exceeds source account daily limit.', 409);
        }
        if (Number(source.balanceCents) < input.amountCents) {
          throw new BankingDomainError('Insufficient available balance in source account.', 409);
        }

        const newSourceBalance = Number(source.balanceCents) - input.amountCents;
        const newDestBalance = Number(destination.balanceCents) + input.amountCents;

        await tx
          .update(bankAccounts)
          .set({ balanceCents: newSourceBalance })
          .where(eq(bankAccounts.id, source.id));

        await tx
          .update(bankAccounts)
          .set({ balanceCents: newDestBalance })
          .where(eq(bankAccounts.id, destination.id));

        const baseRef = generateReferenceId('INT');
        const [outTx] = await tx
          .insert(transactions)
          .values({
            referenceId: `${baseRef}-DR`,
            accountId: source.id,
            counterpartyName: destination.accountName,
            counterpartyAccount: destination.accountNumber,
            txType: 'Internal Transfer',
            direction: 'OUT',
            amountCents: input.amountCents,
            balanceAfterCents: newSourceBalance,
            category: input.category,
            status: 'Settled',
            description: input.description,
          })
          .returning();

        await tx.insert(transactions).values({
          referenceId: `${baseRef}-CR`,
          accountId: destination.id,
          counterpartyName: source.accountName,
          counterpartyAccount: source.accountNumber,
          txType: 'Internal Transfer',
          direction: 'IN',
          amountCents: input.amountCents,
          balanceAfterCents: newDestBalance,
          category: input.category,
          status: 'Settled',
          description: input.description,
        });

        await tx.insert(auditLogs).values({
          userId: user.id,
          action: 'INTERNAL_TRANSFER_SETTLED',
          entityType: 'Transaction',
          entityId: baseRef,
          details: `Transferred $${(input.amountCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} from ${source.accountName} to ${destination.accountName}.`,
        });

        return outTx;
      }

      // External wire transfer
      const [source] = await tx
        .select()
        .from(bankAccounts)
        .where(and(eq(bankAccounts.id, input.fromAccountId), eq(bankAccounts.userId, user.id)))
        .for('update');

      if (!source) {
        throw new BankingDomainError('Source account not found.', 404);
      }
      if (source.status !== 'Active') {
        throw new BankingDomainError('Outbound wires are blocked on frozen accounts.', 409);
      }
      if (input.amountCents > Number(source.dailyLimitCents)) {
        throw new BankingDomainError('Wire exceeds account daily outbound limit.', 409);
      }
      if (Number(source.balanceCents) < input.amountCents) {
        throw new BankingDomainError('Insufficient funds to execute wire transfer.', 409);
      }

      const newBalance = Number(source.balanceCents) - input.amountCents;
      await tx
        .update(bankAccounts)
        .set({ balanceCents: newBalance })
        .where(eq(bankAccounts.id, source.id));

      const refId = generateReferenceId('WIR');
      const [wireTx] = await tx
        .insert(transactions)
        .values({
          referenceId: refId,
          accountId: source.id,
          counterpartyName: input.counterpartyName || 'External Beneficiary',
          counterpartyAccount: input.counterpartyAccount || 'WIRE-EXT',
          txType: 'Wire Transfer',
          direction: 'OUT',
          amountCents: input.amountCents,
          balanceAfterCents: newBalance,
          category: input.category,
          status: 'Settled',
          description: input.description,
        })
        .returning();

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: 'WIRE_TRANSFER_EXECUTED',
        entityType: 'Transaction',
        entityId: refId,
        details: `Sent $${(input.amountCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} wire to ${input.counterpartyName || 'External Beneficiary'}.`,
      });

      return wireTx;
    });
  } catch (error) {
    wrapDbError(error, 'executeTransfer');
  }
}

export async function createBeneficiary(
  uid: string,
  email: string,
  input: {
    name: string;
    bankName: string;
    accountNumber: string;
    routingCode: string;
    country: string;
    currency: string;
  },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(beneficiaries)
        .values({
          userId: user.id,
          ...input,
        })
        .returning();

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: 'BENEFICIARY_ADDED',
        entityType: 'Beneficiary',
        entityId: String(created.id),
        details: `Registered wire payee "${created.name}" at ${created.bankName}.`,
      });

      return created;
    });
  } catch (error) {
    wrapDbError(error, 'createBeneficiary');
  }
}

export async function deleteBeneficiary(uid: string, email: string, beneficiaryId: number) {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(beneficiaries)
      .where(and(eq(beneficiaries.id, beneficiaryId), eq(beneficiaries.userId, user.id)))
      .returning();

    if (deleted.length === 0) {
      throw new BankingDomainError('Beneficiary not found.', 404);
    }

    await db.insert(auditLogs).values({
      userId: user.id,
      action: 'BENEFICIARY_REMOVED',
      entityType: 'Beneficiary',
      entityId: String(beneficiaryId),
      details: `Removed beneficiary "${deleted[0].name}".`,
    });

    return { ok: true };
  } catch (error) {
    wrapDbError(error, 'deleteBeneficiary');
  }
}

export async function issueCorporateCard(
  uid: string,
  email: string,
  input: {
    accountId: number;
    cardHolder: string;
    department: string;
    network: string;
    monthlyLimitCents: number;
  },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    return await db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(bankAccounts)
        .where(and(eq(bankAccounts.id, input.accountId), eq(bankAccounts.userId, user.id)));

      if (!account) {
        throw new BankingDomainError('Linked account not found.', 404);
      }

      const [card] = await tx
        .insert(corporateCards)
        .values({
          userId: user.id,
          accountId: account.id,
          cardHolder: input.cardHolder,
          department: input.department,
          lastFour: generateCardLastFour(),
          network: input.network,
          monthlyLimitCents: input.monthlyLimitCents,
          spentCents: 0,
          expiry: '12/30',
          status: 'Active',
        })
        .returning();

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: 'CARD_ISSUED',
        entityType: 'CorporateCard',
        entityId: `•••• ${card.lastFour}`,
        details: `Issued ${card.network} card for ${card.cardHolder} (${card.department}).`,
      });

      return card;
    });
  } catch (error) {
    wrapDbError(error, 'issueCorporateCard');
  }
}

export async function updateCorporateCard(
  uid: string,
  email: string,
  cardId: number,
  input: { status?: 'Active' | 'Frozen'; monthlyLimitCents?: number },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(corporateCards)
        .where(and(eq(corporateCards.id, cardId), eq(corporateCards.userId, user.id)))
        .for('update');

      if (!existing) {
        throw new BankingDomainError('Corporate card not found.', 404);
      }

      const [updated] = await tx
        .update(corporateCards)
        .set({
          ...(input.status ? { status: input.status } : {}),
          ...(input.monthlyLimitCents !== undefined
            ? { monthlyLimitCents: input.monthlyLimitCents }
            : {}),
        })
        .where(eq(corporateCards.id, existing.id))
        .returning();

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: input.status ? `CARD_${input.status.toUpperCase()}` : 'CARD_LIMIT_UPDATED',
        entityType: 'CorporateCard',
        entityId: `•••• ${updated.lastFour}`,
        details: input.status
          ? `Set card status to ${input.status}.`
          : `Adjusted monthly spend cap to $${(updated.monthlyLimitCents / 100).toLocaleString('en-US')}.`,
      });

      return updated;
    });
  } catch (error) {
    wrapDbError(error, 'updateCorporateCard');
  }
}

export async function repayLoanFacility(
  uid: string,
  email: string,
  loanId: number,
  input: { fromAccountId: number; amountCents: number },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    return await db.transaction(async (tx) => {
      const [loan] = await tx
        .select()
        .from(loanFacilities)
        .where(and(eq(loanFacilities.id, loanId), eq(loanFacilities.userId, user.id)))
        .for('update');

      if (!loan) {
        throw new BankingDomainError('Credit facility not found.', 404);
      }
      if (loan.status === 'Paid Off' || Number(loan.outstandingCents) <= 0) {
        throw new BankingDomainError('This credit facility is already paid off.', 409);
      }

      const [account] = await tx
        .select()
        .from(bankAccounts)
        .where(and(eq(bankAccounts.id, input.fromAccountId), eq(bankAccounts.userId, user.id)))
        .for('update');

      if (!account) {
        throw new BankingDomainError('Funding account not found.', 404);
      }
      if (account.status !== 'Active') {
        throw new BankingDomainError('Funding account is frozen.', 409);
      }

      const paymentCents = Math.min(input.amountCents, Number(loan.outstandingCents));
      if (Number(account.balanceCents) < paymentCents) {
        throw new BankingDomainError('Insufficient balance to make loan repayment.', 409);
      }

      const newBalance = Number(account.balanceCents) - paymentCents;
      const newOutstanding = Number(loan.outstandingCents) - paymentCents;
      const newStatus = newOutstanding === 0 ? 'Paid Off' : 'Active';

      await tx
        .update(bankAccounts)
        .set({ balanceCents: newBalance })
        .where(eq(bankAccounts.id, account.id));

      const [updatedLoan] = await tx
        .update(loanFacilities)
        .set({ outstandingCents: newOutstanding, status: newStatus })
        .where(eq(loanFacilities.id, loan.id))
        .returning();

      const refId = generateReferenceId('LN');
      await tx.insert(transactions).values({
        referenceId: refId,
        accountId: account.id,
        counterpartyName: 'Meridian Credit Desk',
        counterpartyAccount: loan.facilityCode,
        txType: 'Loan Repayment',
        direction: 'OUT',
        amountCents: paymentCents,
        balanceAfterCents: newBalance,
        category: 'Debt Service',
        status: 'Settled',
        description: `Principal repayment on ${loan.facilityName}`,
      });

      await tx.insert(auditLogs).values({
        userId: user.id,
        action: 'LOAN_REPAYMENT_POSTED',
        entityType: 'LoanFacility',
        entityId: loan.facilityCode,
        details: `Applied $${(paymentCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} repayment. Remaining balance: $${(newOutstanding / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}.`,
      });

      return updatedLoan;
    });
  } catch (error) {
    wrapDbError(error, 'repayLoanFacility');
  }
}

export async function exportTransactionsCsv(uid: string, email: string, accountId?: number) {
  try {
    const user = await getOrCreateUser(uid, email);
    const accounts = await db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.userId, user.id));

    const allowedIds = accountId
      ? accounts.filter((a) => a.id === accountId).map((a) => a.id)
      : accounts.map((a) => a.id);

    if (allowedIds.length === 0) {
      return 'Reference,Date,Account,Type,Counterparty,Direction,Amount USD,Balance After USD,Category,Status,Description\n';
    }

    const accountMap = new Map(accounts.map((a) => [a.id, a]));
    const rows = await db
      .select()
      .from(transactions)
      .where(inArray(transactions.accountId, allowedIds))
      .orderBy(desc(transactions.createdAt), desc(transactions.id));

    const escapeCell = (val: string) => {
      const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      return `"${safe.replaceAll('"', '""')}"`;
    };

    const header =
      'Reference,Date,Account,Type,Counterparty,Direction,Amount USD,Balance After USD,Category,Status,Description';
    const lines = rows.map((r) => {
      const acc = accountMap.get(r.accountId);
      const amount = (Number(r.amountCents) / 100).toFixed(2);
      const bal = (Number(r.balanceAfterCents) / 100).toFixed(2);
      const dateStr = new Date(r.createdAt).toISOString();
      return [
        escapeCell(r.referenceId),
        escapeCell(dateStr),
        escapeCell(acc?.accountName ?? ''),
        escapeCell(r.txType),
        escapeCell(r.counterpartyName),
        escapeCell(r.direction),
        amount,
        bal,
        escapeCell(r.category),
        escapeCell(r.status),
        escapeCell(r.description),
      ].join(',');
    });

    // Keep sql reference used cleanly if needed, otherwise clean export
    void sql;
    return [header, ...lines].join('\n');
  } catch (error) {
    wrapDbError(error, 'exportTransactionsCsv');
  }
}
