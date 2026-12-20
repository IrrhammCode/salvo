"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";
import {
  getCurrentUser,
  loginAccount,
  registerAccount,
  resetPasswordWithRecovery,
} from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/workspace";

interface AuthFormProps {
  next?: string | null;
  forceForm?: boolean;
}

export function AuthForm({ next, forceForm = false }: AuthFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register" | "reset">("register");
  const [registered, setRegistered] = useState<{ code: string; name: string } | null>(null);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [secureOk, setSecureOk] = useState(true);

  useEffect(() => {
    setSecureOk(typeof crypto !== "undefined" && Boolean(crypto.subtle));
  }, []);

  // Already signed in on this browser? Go straight to the workspace
  // (unless ?switch=1 asked to show the form for switching accounts).
  useEffect(() => {
    if (!forceForm && getCurrentUser()) router.replace(sanitizeNextPath(next));
  }, [router, next, forceForm]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if ((mode === "register" || mode === "reset") && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "reset") {
        const result = await resetPasswordWithRecovery(email, recoveryCodeInput, password);
        if ("error" in result) {
          setError(result.error);
          return;
        }
        setMode("login");
        setPassword("");
        setConfirm("");
        setRecoveryCodeInput("");
        setResetNotice("Password updated — sign in with your new password.");
        return;
      }
      if (mode === "register") {
        const result = await registerAccount({ name, email, password });
        if ("error" in result) {
          setError(result.error);
          return;
        }
        setRegistered({ code: result.recoveryCode, name: result.user.name });
        return;
      }
      const result = await loginAccount({ email, password });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      router.push(sanitizeNextPath(next));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (nextMode: "login" | "register" | "reset") => {
    setMode(nextMode);
    setError(null);
    setResetNotice(null);
  };

  if (registered) {
    return (
      <div className="animate-fade-up stagger-2 min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(17,17,16,0.04)] sm:p-5">
        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
          Account created
        </div>
        <h2 className="mt-1 text-base font-bold tracking-tight text-ink">
          Save your recovery code, {registered.name}
        </h2>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
          This code is the only way to reset your password in this browser. It is
          shown once and never stored in plain text.
        </p>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-ink bg-canvas px-4 py-3">
          <span className="font-mono text-lg font-bold tracking-wider text-ink">{registered.code}</span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(registered.code).catch(() => {});
            }}
            className="shrink-0 cursor-pointer rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[10px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
          >
            Copy code
          </button>
        </div>
        <button
          type="button"
          onClick={() => router.push(sanitizeNextPath(next))}
          className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
        >
          I&apos;ve saved it — open workspace
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fade-up stagger-2 min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(17,17,16,0.04)] sm:p-5">
      <div className="flex rounded-lg border border-border bg-canvas p-0.5 text-xs" role="tablist" aria-label="Account action">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => switchMode("register")}
          className={`flex-1 cursor-pointer rounded-md px-3 py-1.5 font-bold transition-colors ${
            mode === "register" ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
          }`}
        >
          Create account
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => switchMode("login")}
          className={`flex-1 cursor-pointer rounded-md px-3 py-1.5 font-bold transition-colors ${
            mode === "login" ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
          }`}
        >
          Sign in
        </button>
      </div>

      <h2 className="mt-4 text-base font-bold tracking-tight text-ink">
        {mode === "register"
          ? "Create your local account"
          : mode === "reset"
            ? "Reset password with recovery code"
            : "Welcome back"}
      </h2>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
        {mode === "register"
          ? "Stored only in this browser — password hashed locally, no server, no database."
          : mode === "reset"
            ? "Enter the recovery code you saved at registration, then choose a new password."
            : "Sign in with the email and password you registered in this browser."}
      </p>
      {resetNotice && (
        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {resetNotice}
        </p>
      )}

      <form onSubmit={submit} className="mt-4 flex flex-col gap-3" noValidate>
        {mode === "register" && (
          <div>
            <label htmlFor="auth-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
              Your name
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Irham"
              required
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
          />
        </div>
        {mode === "reset" && (
          <div>
            <label htmlFor="auth-recovery" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
              Recovery code
            </label>
            <input
              id="auth-recovery"
              type="text"
              value={recoveryCodeInput}
              onChange={(e) => setRecoveryCodeInput(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              required
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-sm uppercase tracking-wider text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-password" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
            {mode === "reset" ? "New password" : "Password"}
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "login" ? "Your password" : "At least 8 characters"}
              required
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 pr-10 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-subtle hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        {(mode === "register" || mode === "reset") && (
          <div>
            <label htmlFor="auth-confirm" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
              Confirm password
            </label>
            <input
              id="auth-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat your password"
              required
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
          </div>
        )}

        {!secureOk && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Local accounts need a secure context (http://localhost or HTTPS) to hash passwords. Open this page via localhost or HTTPS.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !secureOk}
          className="mt-1 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {mode === "register" ? "Creating account…" : mode === "reset" ? "Updating password…" : "Signing in…"}
            </>
          ) : (
            <>
              {mode === "register"
                ? "Create account & continue"
                : mode === "reset"
                  ? "Update password"
                  : "Sign in to workspace"}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="mt-3 text-center text-[11px]">
        {mode === "login" ? (
          <button
            type="button"
            onClick={() => switchMode("reset")}
            className="cursor-pointer font-semibold text-ink-muted underline-offset-2 transition hover:text-ink hover:underline"
          >
            Forgot password? Use recovery code
          </button>
        ) : mode === "reset" ? (
          <button
            type="button"
            onClick={() => switchMode("login")}
            className="cursor-pointer font-semibold text-ink-muted underline-offset-2 transition hover:text-ink hover:underline"
          >
            ← Back to sign in
          </button>
        ) : null}
      </div>

      <p className="mt-4 border-t border-border pt-3 font-mono text-[10px] leading-relaxed text-ink-subtle">
        Local accounts only · passwords are salted + hashed (PBKDF2-SHA256) in this browser · each account keeps its own workspace data
      </p>
    </div>
  );
}
