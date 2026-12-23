import React, { useState } from 'react';
import { Trash2, Plus, Send } from 'lucide-react';
import type { BankAccount, Beneficiary } from '../types/banking.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, maskAccountNumber, parseDollarsToCents } from '../utils/format.ts';

interface TransfersViewProps {
  accounts: BankAccount[];
  beneficiaries: Beneficiary[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const TransfersView: React.FC<TransfersViewProps> = ({
  accounts,
  beneficiaries,
  onRefresh,
  onNotify,
}) => {
  const [mode, setMode] = useState<'internal' | 'wire' | 'deposit'>('internal');
  const [fromAccountId, setFromAccountId] = useState<string>(String(accounts[0]?.id ?? ''));
  const [toAccountId, setToAccountId] = useState<string>(String(accounts[1]?.id ?? accounts[0]?.id ?? ''));
  const [counterpartyName, setCounterpartyName] = useState('');
  const [counterpartyAccount, setCounterpartyAccount] = useState('');
  const [amountDollars, setAmountDollars] = useState('');
  const [category, setCategory] = useState('Liquidity Sweep');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add Beneficiary Form
  const [showBenForm, setShowBenForm] = useState(false);
  const [benName, setBenName] = useState('');
  const [benBank, setBenBank] = useState('');
  const [benAccount, setBenAccount] = useState('');
  const [benRouting, setBenRouting] = useState('');
  const [benCountry, setBenCountry] = useState('United States');
  const [benCurrency, setBenCurrency] = useState<'USD' | 'EUR' | 'GBP'>('USD');

  const handleSelectBeneficiary = (b: Beneficiary) => {
    setMode('wire');
    setCounterpartyName(b.name);
    setCounterpartyAccount(b.accountNumber);
    setCategory('Vendor Settlement');
  };

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseDollarsToCents(amountDollars);
    if (!amountCents) {
      onNotify('Enter a valid positive transfer amount.', 'error');
      return;
    }
    const sourceId = Number(fromAccountId);
    if (!sourceId) {
      onNotify('Select an account to proceed.', 'error');
      return;
    }
    if (!description.trim() || description.trim().length < 2) {
      onNotify('Add a brief memo or invoice reference.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        mode,
        fromAccountId: sourceId,
        amountCents,
        category,
        description: description.trim(),
      };
      if (mode === 'internal') {
        payload.toAccountId = Number(toAccountId);
      } else {
        payload.counterpartyName = counterpartyName.trim() || undefined;
        payload.counterpartyAccount = counterpartyAccount.trim() || undefined;
      }

      const res = await authFetch('/api/transfers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        onNotify(body.error || 'Transfer failed.', 'error');
        return;
      }
      setAmountDollars('');
      setDescription('');
      if (mode !== 'internal') {
        setCounterpartyName('');
        setCounterpartyAccount('');
      }
      onNotify(`Settled transaction ${body.transaction.referenceId}.`);
      await onRefresh();
    } catch {
      onNotify('Network error while executing transfer.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/beneficiaries', {
        method: 'POST',
        body: JSON.stringify({
          name: benName.trim(),
          bankName: benBank.trim(),
          accountNumber: benAccount.trim(),
          routingCode: benRouting.trim(),
          country: benCountry.trim(),
          currency: benCurrency,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        onNotify(body.error || 'Failed to add beneficiary.', 'error');
        return;
      }
      setShowBenForm(false);
      setBenName('');
      setBenBank('');
      setBenAccount('');
      setBenRouting('');
      onNotify(`Added beneficiary "${body.beneficiary.name}".`);
      await onRefresh();
    } catch {
      onNotify('Network error while adding beneficiary.', 'error');
    }
  };

  const handleDeleteBeneficiary = async (id: number) => {
    try {
      const res = await authFetch(`/api/beneficiaries/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json();
        onNotify(body.error || 'Could not remove beneficiary.', 'error');
        return;
      }
      onNotify('Beneficiary removed from directory.');
      await onRefresh();
    } catch {
      onNotify('Network error while removing beneficiary.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Transfer Execution Form */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Treasury Transfer Desk</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Atomic, row-locked execution across internal accounts and external wire rails.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['internal', 'wire', 'deposit'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setCategory(
                    tab === 'internal'
                      ? 'Liquidity Sweep'
                      : tab === 'wire'
                      ? 'Vendor Settlement'
                      : 'Client Revenue',
                  );
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'internal' ? 'Internal' : tab === 'wire' ? 'Wire Out' : 'Deposit'}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleExecuteTransfer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {mode === 'deposit' ? 'Destination Account' : 'Source Account'}
              </label>
              <select
                value={fromAccountId}
                onChange={(e) => setFromAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.accountName} ({formatCurrency(acc.balanceCents)})
                  </option>
                ))}
              </select>
            </div>

            {mode === 'internal' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Destination Account
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountName} ({maskAccountNumber(acc.accountNumber)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {mode === 'wire' ? 'Beneficiary Name' : 'Originator / Source'}
                </label>
                <input
                  type="text"
                  required
                  value={counterpartyName}
                  onChange={(e) => setCounterpartyName(e.target.value)}
                  placeholder={mode === 'wire' ? 'e.g. CloudScale Inc.' : 'e.g. Enterprise Client Settlement'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                />
              </div>
            )}
          </div>

          {mode !== 'internal' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {mode === 'wire' ? 'Beneficiary Account / IBAN' : 'Originator Account Reference'}
              </label>
              <input
                type="text"
                required
                value={counterpartyAccount}
                onChange={(e) => setCounterpartyAccount(e.target.value)}
                placeholder="Account or IBAN number"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono text-slate-900 focus:border-[#0F2942] focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Amount (USD)
              </label>
              <input
                type="text"
                required
                value={amountDollars}
                onChange={(e) => setAmountDollars(e.target.value)}
                placeholder="25000.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
              >
                <option value="Liquidity Sweep">Liquidity Sweep</option>
                <option value="Vendor Settlement">Vendor Settlement</option>
                <option value="Client Revenue">Client Revenue</option>
                <option value="Payroll">Payroll</option>
                <option value="Infrastructure">Infrastructure</option>
                <option value="Professional Services">Professional Services</option>
                <option value="Capital">Capital</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Memo / Invoice Reference
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Monthly treasury reserve allocation"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163959] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {submitting
                ? 'Settling...'
                : mode === 'internal'
                ? 'Execute Internal Transfer'
                : mode === 'wire'
                ? 'Submit Wire Transfer'
                : 'Post ACH Deposit'}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Beneficiaries Directory */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Beneficiary Directory</h3>
            <p className="text-xs text-slate-500 mt-0.5">Select a payee to pre-fill wire desk</p>
          </div>
          <button
            type="button"
            onClick={() => setShowBenForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        {showBenForm && (
          <form onSubmit={handleAddBeneficiary} className="p-5 bg-slate-50 border-b border-slate-200 space-y-3">
            <input
              type="text"
              required
              value={benName}
              onChange={(e) => setBenName(e.target.value)}
              placeholder="Legal beneficiary name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={benBank}
              onChange={(e) => setBenBank(e.target.value)}
              placeholder="Receiving bank name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={benAccount}
                onChange={(e) => setBenAccount(e.target.value)}
                placeholder="Account / IBAN"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                value={benRouting}
                onChange={(e) => setBenRouting(e.target.value)}
                placeholder="ABA / SWIFT"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={benCountry}
                onChange={(e) => setBenCountry(e.target.value)}
                placeholder="Country"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <select
                value={benCurrency}
                onChange={(e) => setBenCurrency(e.target.value as 'USD' | 'EUR' | 'GBP')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowBenForm(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163959] cursor-pointer"
              >
                Save Payee
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100">
          {beneficiaries.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No saved beneficiaries yet.</p>
          ) : (
            beneficiaries.map((b) => (
              <div
                key={b.id}
                className="px-6 py-4 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleSelectBeneficiary(b)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <p className="text-sm font-medium text-slate-900 truncate">{b.name}</p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {b.bankName} · {b.country} · {b.currency}
                  </p>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    {maskAccountNumber(b.accountNumber)} · {b.routingCode}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBeneficiary(b.id)}
                  className="p-1.5 text-slate-400 hover:text-red-700 transition-colors cursor-pointer"
                  aria-label={`Remove ${b.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
