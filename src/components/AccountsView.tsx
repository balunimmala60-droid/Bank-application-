import React, { useState } from 'react';
import { Plus, Lock, Unlock, X } from 'lucide-react';
import type { BankAccount } from '../types/banking.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, parseDollarsToCents } from '../utils/format.ts';

interface AccountsViewProps {
  accounts: BankAccount[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  onRefresh,
  onNotify,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState<'Checking' | 'Treasury Savings' | 'Escrow' | 'Payroll'>('Checking');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP'>('USD');
  const [dailyLimitDollars, setDailyLimitDollars] = useState('250000');
  const [initialDepositDollars, setInitialDepositDollars] = useState('0');
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleOpenAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const limitCents = parseDollarsToCents(dailyLimitDollars);
    const initialCents =
      initialDepositDollars.trim() === '' || initialDepositDollars.trim() === '0'
        ? 0
        : parseDollarsToCents(initialDepositDollars);

    if (!accountName.trim() || accountName.trim().length < 2) {
      setFormError('Enter a descriptive commercial account name.');
      return;
    }
    if (!limitCents || limitCents < 100000) {
      setFormError('Daily limit must be at least $1,000.00.');
      return;
    }
    if (initialCents === null) {
      setFormError('Enter a valid non-negative initial deposit amount.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          accountName: accountName.trim(),
          accountType,
          currency,
          dailyLimitCents: limitCents,
          initialDepositCents: initialCents,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setFormError(body.error || 'Could not open commercial account.');
        return;
      }
      setShowModal(false);
      setAccountName('');
      setInitialDepositDollars('0');
      onNotify(`Opened account "${body.account.accountName}".`);
      await onRefresh();
    } catch {
      setFormError('Network error while opening account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleFreeze = async (account: BankAccount) => {
    const nextStatus = account.status === 'Active' ? 'Frozen' : 'Active';
    setUpdatingId(account.id);
    try {
      const res = await authFetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = await res.json();
      if (!res.ok) {
        onNotify(body.error || 'Failed to update account status.', 'error');
        return;
      }
      onNotify(`${account.accountName} is now ${nextStatus}.`);
      await onRefresh();
    } catch {
      onNotify('Network error while updating account.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Commercial Accounts</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect routing identifiers, daily wire limits, and account freeze controls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163959] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Open Account
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Account Name</th>
                <th className="py-3 px-4">Account Number / Routing</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Daily Limit</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-6 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {accounts.map((acc) => (
                <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-4 px-6">
                    <p className="font-semibold text-slate-900">{acc.accountName}</p>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">{acc.iban}</p>
                  </td>
                  <td className="py-4 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    <div>{acc.accountNumber}</div>
                    <div className="text-slate-400">ABA {acc.routingNumber}</div>
                  </td>
                  <td className="py-4 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {acc.accountType} · {acc.currency}
                  </td>
                  <td className="py-4 px-4 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        acc.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'
                      }
                    >
                      {acc.status}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {formatCurrency(acc.dailyLimitCents, acc.currency)}
                  </td>
                  <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {formatCurrency(acc.balanceCents, acc.currency)}
                  </td>
                  <td className="py-4 px-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={updatingId === acc.id}
                      onClick={() => handleToggleFreeze(acc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {acc.status === 'Active' ? (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Freeze
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Unfreeze
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-slate-900">Open Commercial Account</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleOpenAccount} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. EMEA Tax Reserve"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) =>
                      setAccountType(
                        e.target.value as 'Checking' | 'Treasury Savings' | 'Escrow' | 'Payroll',
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none bg-white"
                  >
                    <option value="Checking">Checking</option>
                    <option value="Treasury Savings">Treasury Savings</option>
                    <option value="Escrow">Escrow</option>
                    <option value="Payroll">Payroll</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as 'USD' | 'EUR' | 'GBP')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none bg-white"
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Daily Limit ($)
                  </label>
                  <input
                    type="text"
                    required
                    value={dailyLimitDollars}
                    onChange={(e) => setDailyLimitDollars(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Opening Deposit ($)
                  </label>
                  <input
                    type="text"
                    value={initialDepositDollars}
                    onChange={(e) => setInitialDepositDollars(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163959] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
