"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";
import {
  getCurrentUser,
  loginAccount,
  registerAccount,
} from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/demo-workspace";

interface AuthFormProps {
  next?: string | null;
}

export function AuthForm({ next }: AuthFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("register");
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

  // Already signed in on this browser? Go straight to the workspace.
  useEffect(() => {
    if (getCurrentUser()) router.replace(sanitizeNextPath(next));
  }, [router, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (mode === "register" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const result =
        mode === "register"
          ? await registerAccount({ name, email, password })
          : await loginAccount({ email, password });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      router.push(sanitizeNextPath(next));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setError(null);
  };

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

      <h2 className="mt-4 text-sm font-bold tracking-tight text-ink text-base">
        {mode === "register" ? "Create your local account" : "Welcome back"}
      </h2>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
        {mode === "register"
          ? "Stored only in this browser — password hashed locally, no server, no database."
          : "Sign in with the email and password you registered in this browser."}
      </p>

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
        <div>
          <label htmlFor="auth-password" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
            Password
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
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
        {mode === "register" && (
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
              {mode === "register" ? "Creating account…" : "Signing in…"}
            </>
          ) : (
            <>
              {mode === "register" ? "Create account & open workspace" : "Sign in to workspace"}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <p className="mt-4 border-t border-border pt-3 font-mono text-[10px] leading-relaxed text-ink-subtle">
        Local accounts only · passwords are salted + hashed (PBKDF2-SHA256) in this browser · each account keeps its own workspace data
      </p>
    </div>
  );
}
