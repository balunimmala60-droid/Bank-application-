import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { AppSection, DashboardPayload } from '../types/banking.ts';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  maskAccountNumber,
} from '../utils/format.ts';

interface OverviewViewProps {
  data: DashboardPayload;
  onNavigate: (section: AppSection) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ data, onNavigate }) => {
  const { summary, accounts, transactions } = data;

  const cashflowSeries = useMemo(() => {
    const grouped = new Map<string, { label: string; inflows: number; outflows: number; sortKey: string }>();
    for (const tx of transactions) {
      if (tx.txType === 'Internal Transfer') continue;
      const d = new Date(tx.createdAt);
      const sortKey = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);
      const existing = grouped.get(sortKey) ?? { label, inflows: 0, outflows: 0, sortKey };
      if (tx.direction === 'IN') {
        existing.inflows += tx.amountCents / 100;
      } else {
        existing.outflows += tx.amountCents / 100;
      }
      grouped.set(sortKey, existing);
    }
    return Array.from(grouped.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(-10);
  }, [transactions]);

  const liquiditySeries = useMemo(() => {
    return accounts.map((acc) => ({
      name: acc.accountName.length > 20 ? `${acc.accountName.slice(0, 18)}…` : acc.accountName,
      balance: Number(acc.balanceCents) / 100,
    }));
  }, [accounts]);

  const recentLedger = transactions.slice(0, 7);

  return (
    <div className="space-y-6">
      {/* KPI Summary Row — single-level bordered grid with hairline dividers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Total Liquidity</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {formatCurrency(summary.totalBalanceCents)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {summary.activeAccountCount} active commercial accounts
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Net Treasury Position</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {formatCurrency(summary.netPositionCents)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Total debt {formatCompactCurrency(summary.totalDebtCents)}
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">30-Day External Inflows</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-700 font-mono tabular-nums">
            +{formatCurrency(summary.monthlyInflowCents)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Excludes internal sweeps</p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">30-Day External Outflows</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            -{formatCurrency(summary.monthlyOutflowCents)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {summary.activeCardCount} active corporate cards
          </p>
        </div>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">External Cash Flow Activity</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Settled inflows versus outbound disbursements (USD)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-medium text-[#0F2942] hover:text-[#1E4E79] whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
            >
              View ledger <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full mt-auto">
            {cashflowSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashflowSeries} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value) =>
                      new Intl.NumberFormat('en-US', {
                        style: 'currency',
                        currency: 'USD',
                      }).format(Number(value ?? 0))
                    }
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="inflows" name="Inflows" fill="#0F2942" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="outflows" name="Outflows" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No external cash flow recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Account Allocation</h2>
              <p className="text-xs text-slate-500 mt-0.5">Current balance by commercial account</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className="text-xs font-medium text-[#0F2942] hover:text-[#1E4E79] whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full mt-auto">
            {liquiditySeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={liquiditySeries} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="meridianNavy" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F2942" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0F2942" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${Math.round(v / 1000000)}M`}
                    width={46}
                  />
                  <Tooltip
                    formatter={(value) =>
                      new Intl.NumberFormat('en-US', {
                        style: 'currency',
                        currency: 'USD',
                      }).format(Number(value ?? 0))
                    }
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="balance"
                    name="Balance"
                    stroke="#0F2942"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#meridianNavy)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Open your first commercial account to visualize liquidity.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Accounts List & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Commercial Accounts</h2>
            <button
              type="button"
              onClick={() => onNavigate('transfers')}
              className="text-xs font-medium text-[#0F2942] hover:text-[#1E4E79] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Move funds
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{acc.accountName}</p>
                  <p className="mt-0.5 text-xs text-slate-500 font-mono">
                    {acc.accountType} · {maskAccountNumber(acc.accountNumber)} · {acc.status}
                  </p>
                </div>
                <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums whitespace-nowrap shrink-0">
                  {formatCurrency(acc.balanceCents, acc.currency)}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Settled Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-medium text-[#0F2942] hover:text-[#1E4E79] whitespace-nowrap shrink-0 cursor-pointer"
            >
              All transactions
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6">Counterparty</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-6 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentLedger.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-6">
                      <div className="flex items-center gap-2.5">
                        {tx.direction === 'IN' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate max-w-[200px]">
                            {tx.counterpartyName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono truncate">
                            {tx.referenceId}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.txType}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap font-mono tabular-nums">
                      {formatDate(tx.createdAt)}
                    </td>
                    <td
                      className={`py-3 px-6 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        tx.direction === 'IN' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.direction === 'IN' ? '+' : '-'}
                      {formatCurrency(tx.amountCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
