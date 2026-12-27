import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, LogIn, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.');
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await login(username, password);
      const isSuper = signedIn.role === 'super_admin';
      notify(
        `Welcome, ${signedIn.fullName || signedIn.username}`,
        isSuper
          ? 'Signed in with Super Admin full institutional access.'
          : 'Signed in to the Admissions Officer Portal.',
        'success'
      );
      navigate(isSuper ? '/' : '/admissions', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username/email or password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#142845] via-[#1E3A5F] to-[#0F2038] p-4">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-white/20 overflow-hidden">
        {/* Top Navy Accent Banner */}
        <div className="bg-[#1E3A5F] px-8 pt-8 pb-7 text-center relative">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white p-2 shadow-lg ring-4 ring-[#D4AF37]/30">
            <img
              src="/assets/cms-logo.png"
              alt="Christ Mission School logo"
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-white tracking-wide">
            Christ Mission School
          </h1>
          <p className="mt-1 text-xs font-medium uppercase tracking-widest text-[#D4AF37]">
            Purnea, Bihar · Admin Console
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5" noValidate>
          <div>
            <label htmlFor="cms-username" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Username or Email
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="cms-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username or staff email"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 transition"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="cms-password" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="cms-password"
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 transition"
                required
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label={showPass ? 'Hide password' : 'Show password'}
                title={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#142845] transition disabled:opacity-60"
          >
            <LogIn className="h-4 w-4 text-[#D4AF37]" />
            {submitting ? 'Signing In…' : 'Sign In to Dashboard'}
          </button>

          <div className="flex items-center justify-between pt-2 text-xs text-slate-500 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Secure Academic Portal
            </span>
            <a href="/index.html" className="font-medium text-[#1E3A5F] hover:underline">
              ← Back to Website
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
