import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { BankAccount, LoanFacility } from '../types/banking.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, formatRateBps, parseDollarsToCents } from '../utils/format.ts';

interface LoansViewProps {
  accounts: BankAccount[];
  loans: LoanFacility[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const LoansView: React.FC<LoansViewProps> = ({
  accounts,
  loans,
  onRefresh,
  onNotify,
}) => {
  const [selectedLoan, setSelectedLoan] = useState<LoanFacility | null>(null);
  const [fromAccountId, setFromAccountId] = useState(String(accounts[0]?.id ?? ''));
  const [amountDollars, setAmountDollars] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openRepayModal = (loan: LoanFacility) => {
    setSelectedLoan(loan);
    setFromAccountId(String(accounts[0]?.id ?? ''));
    const suggested = Math.min(loan.monthlyPaymentCents, loan.outstandingCents) / 100;
    setAmountDollars(suggested.toFixed(2));
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan) return;
    const amountCents = parseDollarsToCents(amountDollars);
    if (!amountCents) {
      onNotify('Enter a valid repayment amount.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch(`/api/loans/${selectedLoan.id}/repay`, {
        method: 'POST',
        body: JSON.stringify({
          fromAccountId: Number(fromAccountId),
          amountCents,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        onNotify(body.error || 'Repayment failed.', 'error');
        return;
      }
      setSelectedLoan(null);
      onNotify(`Repayment applied to ${selectedLoan.facilityCode}.`);
      await onRefresh();
    } catch {
      onNotify('Network error while posting repayment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Credit Facilities</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Track commercial term loans, amortization progress, and post instant principal repayments.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {loans.map((loan) => {
          const repaid = Math.max(0, loan.principalCents - loan.outstandingCents);
          const pct =
            loan.principalCents > 0 ? Math.round((repaid / loan.principalCents) * 100) : 0;

          return (
            <div
              key={loan.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{loan.facilityName}</h3>
                    <p className="mt-1 text-xs text-slate-500 font-mono">
                      {loan.facilityCode} · {formatRateBps(loan.interestRateBps)} APR ·{' '}
                      {loan.termMonths} mos
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      loan.status === 'Paid Off' ? 'text-emerald-700' : 'text-slate-700'
                    }`}
                  >
                    {loan.status}
                  </span>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">Outstanding Principal</p>
                    <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {formatCurrency(loan.outstandingCents)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Original Facility</p>
                    <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-500">
                      {formatCurrency(loan.principalCents)}
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>Principal amortized</span>
                    <span className="font-mono tabular-nums font-medium text-slate-800">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0F2942]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                <div className="text-xs text-slate-500">
                  Scheduled payment{' '}
                  <span className="font-mono tabular-nums text-slate-800 font-medium">
                    {formatCurrency(loan.monthlyPaymentCents)}
                  </span>{' '}
                  · Due {loan.nextPaymentDate}
                </div>

                {loan.status === 'Active' && (
                  <button
                    type="button"
                    onClick={() => openRepayModal(loan)}
                    className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163959] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Make Payment
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selectedLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">
                Repay {selectedLoan.facilityCode}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedLoan(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Remaining balance:{' '}
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {formatCurrency(selectedLoan.outstandingCents)}
              </span>
            </p>
            <form onSubmit={handleRepay} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Funding Account
                </label>
                <select
                  value={fromAccountId}
                  onChange={(e) => setFromAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={String(acc.id)}>
                      {acc.accountName} ({formatCurrency(acc.balanceCents)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payment Amount (USD)
                </label>
                <input
                  type="text"
                  required
                  value={amountDollars}
                  onChange={(e) => setAmountDollars(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedLoan(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163959] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Processing...' : 'Post Repayment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
