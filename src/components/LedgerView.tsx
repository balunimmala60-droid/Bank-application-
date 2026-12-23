import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { BankAccount, BankTransaction } from '../types/banking.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, formatDateTime } from '../utils/format.ts';

interface LedgerViewProps {
  accounts: BankAccount[];
  transactions: BankTransaction[];
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  accounts,
  transactions,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'IN' | 'OUT'>('all');
  const [exporting, setExporting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (accountFilter !== 'all' && String(tx.accountId) !== accountFilter) return false;
      if (directionFilter !== 'all' && tx.direction !== directionFilter) return false;
      if (!q) return true;
      return (
        tx.referenceId.toLowerCase().includes(q) ||
        tx.counterpartyName.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q) ||
        tx.txType.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q)
      );
    });
  }, [transactions, query, accountFilter, directionFilter]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const qs = accountFilter !== 'all' ? `?accountId=${encodeURIComponent(accountFilter)}` : '';
      const res = await authFetch(`/api/transactions/export${qs}`);
      if (!res.ok) {
        onNotify('Unable to export CSV statement.', 'error');
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'meridian-ledger-statement.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Statement exported as CSV.');
    } catch {
      onNotify('Error exporting statement.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Transaction Ledger</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {filtered.length} settled entries matching current filters.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'Exporting...' : 'Download CSV'}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference, counterparty, memo, or category"
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
          />
        </div>

        <select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0F2942] focus:outline-none"
        >
          <option value="all">All Accounts</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={String(acc.id)}>
              {acc.accountName}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'IN', 'OUT'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirectionFilter(dir)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                directionFilter === dir
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dir === 'all' ? 'All' : dir === 'IN' ? 'Credits' : 'Debits'}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Reference / Timestamp</th>
                <th className="py-3 px-4">Counterparty</th>
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-4">Type / Category</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-6 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                    No transactions match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <p className="font-mono text-xs font-medium text-slate-900">
                        {tx.referenceId}
                      </p>
                      <p className="font-mono text-xs text-slate-400 mt-0.5 tabular-nums">
                        {formatDateTime(tx.createdAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 max-w-[260px]">
                      <p className="font-medium text-slate-900 truncate">{tx.counterpartyName}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{tx.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.accountName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.txType} · {tx.category}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        tx.direction === 'IN' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.direction === 'IN' ? '+' : '-'}
                      {formatCurrency(tx.amountCents)}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {formatCurrency(tx.balanceAfterCents)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
