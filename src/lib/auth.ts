/**
 * Local account system (no server, no database).
 *
 * Accounts and sessions live in this browser's localStorage. Passwords are
 * hashed with PBKDF2-SHA256 (100k iterations, random 16-byte salt) via Web
 * Crypto — plaintext passwords are never stored. Each account gets its own
 * isolated workspace snapshot (batches, memory, offers, suppression).
 */

export const ACCOUNTS_KEY = "salvo_accounts_v1";
export const SESSION_KEY = "salvo_session_v1";
export const ACCOUNT_DATA_KEY = "salvo_account_data_v1";
const GUEST_ID = "__guest__";

const DATA_KEYS = [
  "salvo_demo_workspace_v1",
  "salvo_angle_memory_v1",
  "salvo_offer_library_v1",
  "salvo_suppression_v1",
  "salvo_integrations_v1",
  "salvo_storage_reset_v2",
];

export interface LocalAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  recoveryHash?: string;
  recoverySalt?: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

interface Session {
  userId: string;
  email: string;
  name: string;
  at: string;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function deriveHash(password: string, salt: Uint8Array): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Secure context required for local accounts (use http://localhost or https).");
  }
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: 100_000,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

function loadAccounts(s: Storage): LocalAccount[] {
  try {
    const raw = JSON.parse(s.getItem(ACCOUNTS_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (a): a is LocalAccount =>
        !!a &&
        typeof a === "object" &&
        typeof a.id === "string" &&
        typeof a.email === "string" &&
        typeof a.passwordHash === "string" &&
        typeof a.salt === "string",
    );
  } catch {
    return [];
  }
}

function saveAccounts(s: Storage, accounts: LocalAccount[]) {
  s.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function loadSession(s: Storage): Session | null {
  try {
    const raw = JSON.parse(s.getItem(SESSION_KEY) ?? "null");
    if (!raw || typeof raw !== "object" || typeof raw.userId !== "string") return null;
    return raw as Session;
  } catch {
    return null;
  }
}

function readDataSnapshot(s: Storage): Record<string, string> {
  const snap: Record<string, string> = {};
  for (const key of DATA_KEYS) {
    const v = s.getItem(key);
    if (v !== null) snap[key] = v;
  }
  return snap;
}

function loadDataMap(s: Storage): Record<string, Record<string, string>> {
  try {
    const raw = JSON.parse(s.getItem(ACCOUNT_DATA_KEY) ?? "{}");
    return raw && typeof raw === "object" ? (raw as Record<string, Record<string, string>>) : {};
  } catch {
    return {};
  }
}

/** Snapshot the currently active data keys into the given owner bucket. */
function stashCurrentData(s: Storage, ownerId: string) {
  const map = loadDataMap(s);
  map[ownerId] = readDataSnapshot(s);
  s.setItem(ACCOUNT_DATA_KEY, JSON.stringify(map));
}

/** Load an owner's data snapshot into the active data keys (empty if none). */
function applyDataSnapshot(s: Storage, ownerId: string) {
  const map = loadDataMap(s);
  const snap = map[ownerId] ?? {};
  for (const key of DATA_KEYS) s.removeItem(key);
  for (const [key, value] of Object.entries(snap)) {
    if (DATA_KEYS.includes(key)) s.setItem(key, value);
  }
}

function toUser(account: LocalAccount): AuthUser {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    createdAt: account.createdAt,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let code = "";
  for (let i = 0; i < 12; i++) {
    if (i > 0 && i % 4 === 0) code += "-";
    code += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return code;
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; recoveryCode: string } | { error: string }> {
  const s = storage();
  if (!s) return { error: "Browser storage is unavailable." };
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const password = input.password;

  if (name.length < 2) return { error: "Enter your name (at least 2 characters)." };
  if (!isValidEmail(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const accounts = loadAccounts(s);
  if (accounts.some((a) => a.email === email)) {
    return { error: "An account with this email already exists in this browser. Sign in instead." };
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const recoverySalt = crypto.getRandomValues(new Uint8Array(16));
  const recoveryCode = generateRecoveryCode();
  let passwordHash: string;
  let recoveryHash: string;
  try {
    passwordHash = await deriveHash(password, salt);
    recoveryHash = await deriveHash(normalizeRecoveryCode(recoveryCode), recoverySalt);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not hash password." };
  }

  const account: LocalAccount = {
    id: `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    email,
    passwordHash,
    salt: toBase64(salt),
    recoveryHash,
    recoverySalt: toBase64(recoverySalt),
    createdAt: new Date().toISOString(),
  };

  // Stash whatever data is currently active (guest or previous user), then start fresh.
  const existingSession = loadSession(s);
  stashCurrentData(s, existingSession?.userId ?? GUEST_ID);
  applyDataSnapshot(s, account.id);

  saveAccounts(s, [...accounts, account]);
  const session: Session = {
    userId: account.id,
    email: account.email,
    name: account.name,
    at: new Date().toISOString(),
  };
  s.setItem(SESSION_KEY, JSON.stringify(session));
  return { user: toUser(account), recoveryCode };
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser } | { error: string }> {
  const s = storage();
  if (!s) return { error: "Browser storage is unavailable." };
  const email = normalizeEmail(input.email);
  const accounts = loadAccounts(s);
  const account = accounts.find((a) => a.email === email);
  if (!account) return { error: "No account found for this email in this browser." };

  let hash: string;
  try {
    hash = await deriveHash(input.password, fromBase64(account.salt));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not verify password." };
  }
  if (hash !== account.passwordHash) return { error: "Incorrect password." };

  const existingSession = loadSession(s);
  stashCurrentData(s, existingSession?.userId ?? GUEST_ID);
  applyDataSnapshot(s, account.id);

  const session: Session = {
    userId: account.id,
    email: account.email,
    name: account.name,
    at: new Date().toISOString(),
  };
  s.setItem(SESSION_KEY, JSON.stringify(session));
  return { user: toUser(account) };
}

export function logoutAccount(): void {
  const s = storage();
  if (!s) return;
  const session = loadSession(s);
  if (session) stashCurrentData(s, session.userId);
  applyDataSnapshot(s, GUEST_ID);
  s.removeItem(SESSION_KEY);
}

export function getCurrentUser(): AuthUser | null {
  const s = storage();
  if (!s) return null;
  const session = loadSession(s);
  if (!session) return null;
  const account = loadAccounts(s).find((a) => a.id === session.userId);
  if (!account) return null;
  return toUser(account);
}


/** Permanently delete the signed-in account (requires password confirmation). */
export async function deleteAccount(
  password: string,
): Promise<{ ok: true } | { error: string }> {
  const s = storage();
  if (!s) return { error: "Browser storage is unavailable." };
  const session = loadSession(s);
  if (!session) return { error: "You are not signed in." };
  const accounts = loadAccounts(s);
  const account = accounts.find((a) => a.id === session.userId);
  if (!account) return { error: "Account not found." };

  let hash: string;
  try {
    hash = await deriveHash(password, fromBase64(account.salt));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not verify password." };
  }
  if (hash !== account.passwordHash) return { error: "Incorrect password." };

  saveAccounts(
    s,
    accounts.filter((a) => a.id !== account.id),
  );
  const map = loadDataMap(s);
  delete map[account.id];
  s.setItem(ACCOUNT_DATA_KEY, JSON.stringify(map));
  applyDataSnapshot(s, GUEST_ID);
  s.removeItem(SESSION_KEY);
  return { ok: true };
}


/** Reset password using the one-time recovery code shown at registration. */
export async function resetPasswordWithRecovery(
  emailInput: string,
  recoveryCodeInput: string,
  newPassword: string,
): Promise<{ ok: true } | { error: string }> {
  const s = storage();
  if (!s) return { error: "Browser storage is unavailable." };
  if (newPassword.length < 8) return { error: "New password must be at least 8 characters." };
  const email = normalizeEmail(emailInput);
  const accounts = loadAccounts(s);
  const account = accounts.find((a) => a.email === email);
  if (!account) return { error: "No account found for this email in this browser." };
  if (!account.recoveryHash || !account.recoverySalt) {
    return { error: "This account has no recovery code (created before recovery codes existed)." };
  }
  let codeHash: string;
  try {
    codeHash = await deriveHash(
      normalizeRecoveryCode(recoveryCodeInput),
      fromBase64(account.recoverySalt),
    );
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not verify recovery code." };
  }
  if (codeHash !== account.recoveryHash) return { error: "Recovery code is incorrect." };

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await deriveHash(newPassword, salt);
  const updated: LocalAccount = { ...account, passwordHash, salt: toBase64(salt) };
  saveAccounts(s, accounts.map((a) => (a.id === account.id ? updated : a)));
  return { ok: true };
}

/** Change the signed-in account's password (requires the current password). */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: true } | { error: string }> {
  const s = storage();
  if (!s) return { error: "Browser storage is unavailable." };
  if (newPassword.length < 8) return { error: "New password must be at least 8 characters." };
  const session = loadSession(s);
  if (!session) return { error: "You are not signed in." };
  const accounts = loadAccounts(s);
  const account = accounts.find((a) => a.id === session.userId);
  if (!account) return { error: "Account not found." };
  const currentHash = await deriveHash(currentPassword, fromBase64(account.salt));
  if (currentHash !== account.passwordHash) return { error: "Current password is incorrect." };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await deriveHash(newPassword, salt);
  const updated: LocalAccount = { ...account, passwordHash, salt: toBase64(salt) };
  saveAccounts(s, accounts.map((a) => (a.id === account.id ? updated : a)));
  return { ok: true };
}
