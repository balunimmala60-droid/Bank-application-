import React, { useState } from 'react';
import { Building2, ShieldCheck, ArrowRight, AlertCircle } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

const HQ_IMAGE = '/src/assets/images/meridian_hq_architecture_1797991612142.jpg';

export const SignInView: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Sign-in window was closed before completing authentication.'
          : 'Unable to sign in right now. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Architectural Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-[#0F2942]">
        {!imgFailed ? (
          <img
            src={HQ_IMAGE}
            alt="Meridian Commercial Banking Headquarters at dusk"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#091929] via-[#0F2942] to-[#1E4E79]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#091929]/90 via-[#091929]/45 to-[#091929]/25" />

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 text-white w-full">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-white/90" strokeWidth={1.75} />
            <span className="text-base font-semibold tracking-tight">Meridian Commercial</span>
          </div>

          <div className="max-w-xl">
            <h1 className="text-4xl xl:text-5xl font-semibold tracking-tight leading-[1.12] [text-wrap:balance]">
              Institutional treasury and ledger operations
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-200/90 max-w-lg">
              Manage multi-account liquidity, execute atomic internal and wire settlements, oversee
              corporate spend limits, and maintain a complete audit trail on relational SQL storage.
            </p>
            <div className="mt-10 pt-8 border-t border-white/15 grid grid-cols-3 gap-8">
              <div>
                <p className="text-xl font-semibold tabular-nums font-mono">ACID</p>
                <p className="mt-1 text-xs text-slate-300">Row-locked transfers</p>
              </div>
              <div>
                <p className="text-xl font-semibold tabular-nums font-mono">SQL</p>
                <p className="mt-1 text-xs text-slate-300">Normalized PostgreSQL</p>
              </div>
              <div>
                <p className="text-xl font-semibold tabular-nums font-mono">Java 21</p>
                <p className="mt-1 text-xs text-slate-300">Spring &amp; JDBC specs</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300/80">
            Meridian Commercial Banking · Enterprise Treasury Platform
          </p>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-8 py-12 sm:px-14 lg:px-16 bg-slate-50">
        <div className="mx-auto w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-10 text-[#0F2942]">
            <Building2 className="h-5 w-5" strokeWidth={1.75} />
            <span className="text-base font-semibold tracking-tight">Meridian Commercial</span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sign in to Treasury Portal
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
            Authenticate with your corporate Google account to access your accounts, wire desk, and
            real-time SQL ledger.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="mt-8 w-full flex items-center justify-center gap-2.5 rounded-lg bg-[#0F2942] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#163959] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>{loading ? 'Verifying identity...' : 'Continue with Google'}</span>
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-3 text-xs text-slate-500">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Every banking request verifies your signed identity token server-side before reading
                or mutating account balances.
              </p>
            </div>
            <p className="text-slate-500 leading-relaxed pl-6">
              First-time sign-in automatically provisions sample commercial accounts, ledger history,
              corporate cards, and credit facilities for immediate exploration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
