import React, { useState } from 'react';
import { Plus, Lock, Unlock, X } from 'lucide-react';
import type { BankAccount, CorporateCard } from '../types/banking.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, parseDollarsToCents } from '../utils/format.ts';

const CARD_SURFACE_IMAGE = '/src/assets/images/corporate_card_surface_1797991614681.jpg';

interface CardsViewProps {
  accounts: BankAccount[];
  cards: CorporateCard[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const CardsView: React.FC<CardsViewProps> = ({
  accounts,
  cards,
  onRefresh,
  onNotify,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [accountId, setAccountId] = useState(String(accounts[0]?.id ?? ''));
  const [cardHolder, setCardHolder] = useState('');
  const [department, setDepartment] = useState('Operations');
  const [network, setNetwork] = useState<'Visa Commercial' | 'Mastercard Corporate'>('Visa Commercial');
  const [limitDollars, setLimitDollars] = useState('25000');
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleIssueCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyLimitCents = parseDollarsToCents(limitDollars);
    if (!monthlyLimitCents || monthlyLimitCents < 50000) {
      onNotify('Monthly spending limit must be at least $500.00.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/cards', {
        method: 'POST',
        body: JSON.stringify({
          accountId: Number(accountId),
          cardHolder: cardHolder.trim(),
          department: department.trim(),
          network,
          monthlyLimitCents,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        onNotify(body.error || 'Could not issue corporate card.', 'error');
        return;
      }
      setShowModal(false);
      setCardHolder('');
      onNotify(`Issued corporate card ending in ${body.card.lastFour}.`);
      await onRefresh();
    } catch {
      onNotify('Network error while issuing card.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleFreeze = async (card: CorporateCard) => {
    const nextStatus = card.status === 'Active' ? 'Frozen' : 'Active';
    setUpdatingId(card.id);
    try {
      const res = await authFetch(`/api/cards/${card.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = await res.json();
      if (!res.ok) {
        onNotify(body.error || 'Could not update card status.', 'error');
        return;
      }
      onNotify(`Card ending in ${card.lastFour} is now ${nextStatus}.`);
      await onRefresh();
    } catch {
      onNotify('Network error while updating card.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Corporate Cards</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Issue virtual commercial cards and control departmental spending caps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163959] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Issue Card
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {cards.map((card) => {
          const utilization =
            card.monthlyLimitCents > 0
              ? Math.min(100, Math.round((card.spentCents / card.monthlyLimitCents) * 100))
              : 0;
          return (
            <div
              key={card.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              {/* Physical Card Visual */}
              <div className="relative h-48 w-full overflow-hidden bg-[#0F172A] text-white p-6 flex flex-col justify-between">
                {!imgFailed ? (
                  <img
                    src={CARD_SURFACE_IMAGE}
                    alt="Brushed dark metal corporate card texture"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className={`absolute inset-0 h-full w-full object-cover ${
                      card.status === 'Frozen' ? 'opacity-40 grayscale' : 'opacity-85'
                    }`}
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-[#0F2942] to-slate-800" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/20" />

                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-white/90">
                    Meridian Commercial
                  </span>
                  <span className="text-xs font-medium text-slate-200">
                    {card.status}
                  </span>
                </div>

                <div className="relative z-10">
                  <p className="font-mono text-lg tracking-widest tabular-nums text-white">
                    •••• •••• •••• {card.lastFour}
                  </p>
                  <div className="mt-4 flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-300 truncate">{card.cardHolder}</p>
                      <p className="text-[11px] text-slate-400 truncate">{card.department}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-slate-400">Exp {card.expiry}</p>
                      <p className="text-xs font-medium text-slate-200">{card.network}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Spend & Controls */}
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-slate-500">Monthly utilization</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(card.spentCents)} / {formatCurrency(card.monthlyLimitCents)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-transform origin-left ${
                        utilization > 85 ? 'bg-amber-600' : 'bg-[#0F2942]'
                      }`}
                      style={{ width: `${utilization}%` }}
                    />
                  </div>
                  <p className="mt-2.5 text-xs text-slate-500 truncate">
                    Linked to {card.accountName}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={updatingId === card.id}
                  onClick={() => handleToggleFreeze(card)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {card.status === 'Active' ? (
                    <>
                      <Lock className="h-3.5 w-3.5" /> Freeze Card
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5" /> Unfreeze Card
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-slate-900">Issue Virtual Corporate Card</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleIssueCard} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cardholder / Desk Name
                </label>
                <input
                  type="text"
                  required
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  placeholder="e.g. Elena Rostova"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Network
                  </label>
                  <select
                    value={network}
                    onChange={(e) =>
                      setNetwork(e.target.value as 'Visa Commercial' | 'Mastercard Corporate')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Visa Commercial">Visa Commercial</option>
                    <option value="Mastercard Corporate">Mastercard Corporate</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Funding Account
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={String(acc.id)}>
                      {acc.accountName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Monthly Limit (USD)
                </label>
                <input
                  type="text"
                  required
                  value={limitDollars}
                  onChange={(e) => setLimitDollars(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3">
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
                  {submitting ? 'Issuing...' : 'Issue Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
