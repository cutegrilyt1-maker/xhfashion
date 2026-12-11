import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Delete, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { authReady, isAdmin, verifyAdminPin } = useStore();

  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && isAdmin) {
      navigate('/admin', { replace: true });
    }
  }, [authReady, isAdmin, navigate]);

  const submitPin = async (pinValue: string) => {
    setErrorMsg(null);
    const cleaned = pinValue.replace(/\D/g, '');
    if (cleaned.length < 4) {
      setErrorMsg('Please enter your personal admin PIN.');
      return;
    }

    setSubmitting(true);
    const result = await verifyAdminPin(cleaned);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Invalid admin PIN. Please try again.');
      setPinInput('');
      return;
    }

    navigate('/admin', { replace: true });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPin(pinInput);
  };

  const handleDigitTap = (digit: string) => {
    setErrorMsg(null);
    setPinInput((prev) => (prev.length < 12 ? `${prev}${digit}` : prev));
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#FFF5F8] via-[#FFFDFD] to-[#FDF4E7] flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl bg-white border border-[#EADBCB] p-7 sm:p-8 space-y-6 shadow-[0_20px_50px_-24px_rgba(214,51,108,0.28)]">
        <div className="space-y-1.5 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#E2447E] to-[#BC2258] text-white flex items-center justify-center mb-3 shadow-md">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#B08855] font-semibold">
            XH FASHION Private Portal
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#23131A]">
            Admin Control Access
          </h1>
          <p className="text-xs text-[#6D5460]">
            Enter your personal numeric admin PIN to unlock the store dashboard.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-pin-input" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
              Personal Admin PIN
            </label>
            <div className="relative">
              <input
                id="admin-pin-input"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                autoFocus
                autoComplete="off"
                maxLength={12}
                value={pinInput}
                onChange={(e) => {
                  setErrorMsg(null);
                  setPinInput(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="••••"
                className="w-full h-12 pl-4 pr-12 rounded-xl border border-[#EADBCB] bg-[#FFF9FB] text-lg font-mono tracking-[0.35em] text-center text-[#23131A] focus:outline-none focus:border-[#D6336C]"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-[#7E6370] hover:text-[#D6336C]"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile-friendly Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2 pt-1" aria-label="Numeric keypad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigitTap(d)}
                className="h-11 rounded-xl border border-[#EADBCB] bg-white hover:border-[#D6336C] hover:bg-[#FFF5F8] text-sm font-mono font-semibold text-[#23131A] transition-colors active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setErrorMsg(null);
              }}
              className="h-11 rounded-xl border border-[#EADBCB] bg-[#FFF9FB] text-xs font-semibold text-[#6D5460] hover:text-[#D6336C] transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handleDigitTap('0')}
              className="h-11 rounded-xl border border-[#EADBCB] bg-white hover:border-[#D6336C] hover:bg-[#FFF5F8] text-sm font-mono font-semibold text-[#23131A] transition-colors active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              aria-label="Backspace"
              onClick={() => setPinInput((prev) => prev.slice(0, -1))}
              className="h-11 rounded-xl border border-[#EADBCB] bg-[#FFF9FB] inline-flex items-center justify-center text-[#6D5460] hover:text-[#D6336C] transition-colors"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-pink-lux w-full h-12 rounded-xl text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Verifying PIN...' : 'Unlock Admin Panel'}</span>
          </button>
        </form>

        <div className="border-t border-[#F4E6EC] pt-4 text-center space-y-2">
          <p className="text-[11px] text-[#7E6370]">
            Restricted strictly to authorized store administrators.
          </p>
          <Link to="/" className="inline-block text-xs text-[#D6336C] hover:underline font-medium">
            &larr; Return to Storefront
          </Link>
        </div>
      </div>
    </main>
  );
}
