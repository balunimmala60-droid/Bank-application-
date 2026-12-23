export interface BankUser {
  id: number;
  email: string;
  displayName: string;
  role: string;
  createdAt: string;
}

export interface BankAccount {
  id: number;
  accountNumber: string;
  routingNumber: string;
  iban: string;
  accountName: string;
  accountType: string;
  currency: string;
  balanceCents: number;
  dailyLimitCents: number;
  status: string;
  createdAt: string;
}

export interface BankTransaction {
  id: number;
  referenceId: string;
  accountId: number;
  accountName?: string;
  accountNumber?: string;
  counterpartyName: string;
  counterpartyAccount: string;
  txType: string;
  direction: 'IN' | 'OUT';
  amountCents: number;
  balanceAfterCents: number;
  category: string;
  status: string;
  description: string;
  createdAt: string;
}

export interface Beneficiary {
  id: number;
  name: string;
  bankName: string;
  accountNumber: string;
  routingCode: string;
  country: string;
  currency: string;
  createdAt: string;
}

export interface CorporateCard {
  id: number;
  accountId: number;
  accountName?: string;
  cardHolder: string;
  department: string;
  lastFour: string;
  network: string;
  monthlyLimitCents: number;
  spentCents: number;
  expiry: string;
  status: string;
  createdAt: string;
}

export interface LoanFacility {
  id: number;
  facilityCode: string;
  facilityName: string;
  principalCents: number;
  outstandingCents: number;
  interestRateBps: number;
  termMonths: number;
  monthlyPaymentCents: number;
  nextPaymentDate: string;
  status: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface DashboardPayload {
  user: BankUser;
  accounts: BankAccount[];
  transactions: BankTransaction[];
  beneficiaries: Beneficiary[];
  cards: CorporateCard[];
  loans: LoanFacility[];
  auditLogs: AuditLogEntry[];
  summary: {
    totalBalanceCents: number;
    totalDebtCents: number;
    netPositionCents: number;
    monthlyInflowCents: number;
    monthlyOutflowCents: number;
    activeAccountCount: number;
    activeCardCount: number;
  };
}

export type AppSection =
  | 'overview'
  | 'accounts'
  | 'transfers'
  | 'ledger'
  | 'cards'
  | 'loans'
  | 'audit'
  | 'specs';
