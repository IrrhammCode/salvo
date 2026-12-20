import test from "node:test";
import assert from "node:assert/strict";

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

function installStorage() {
  const storage = makeStorage();
  // @ts-expect-error minimal localStorage shim
  globalThis.window = { localStorage: storage };
  return storage;
}

const auth = await import("../src/lib/auth.ts");

test("registerAccount validates input and stores a salted hash (never plaintext)", async () => {
  const storage = installStorage();
  const badEmail = await auth.registerAccount({ name: "A", email: "nope", password: "password123" });
  assert("error" in badEmail);
  const shortPass = await auth.registerAccount({ name: "Ann", email: "ann@test.dev", password: "short" });
  assert("error" in shortPass);

  const ok = await auth.registerAccount({ name: "Ann Founder", email: "Ann@Test.dev", password: "password123" });
  assert("user" in ok);
  assert("recoveryCode" in ok && /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(ok.recoveryCode));
  assert.equal(ok.user.email, "ann@test.dev");
  const raw = storage.getItem(auth.ACCOUNTS_KEY) ?? "";
  assert(!raw.includes("password123"));
  const accounts = JSON.parse(raw);
  assert.equal(accounts.length, 1);
  assert(accounts[0].passwordHash.length > 20);
  assert(accounts[0].salt.length > 10);
  assert.equal(auth.getCurrentUser()?.email, "ann@test.dev");
});

test("duplicate email is rejected and wrong password fails login", async () => {
  installStorage();
  await auth.registerAccount({ name: "Ann", email: "ann@test.dev", password: "password123" });
  auth.logoutAccount();
  const dup = await auth.registerAccount({ name: "Other", email: "ANN@test.dev", password: "password456" });
  assert("error" in dup && /already exists/.test(dup.error));
  const wrong = await auth.loginAccount({ email: "ann@test.dev", password: "wrongpass" });
  assert("error" in wrong && /Incorrect password/.test(wrong.error));
  const missing = await auth.loginAccount({ email: "nobody@test.dev", password: "password123" });
  assert("error" in missing);
  const ok = await auth.loginAccount({ email: "ann@test.dev", password: "password123" });
  assert("user" in ok);
});

test("workspace data is isolated per account and restored on login/logout", async () => {
  const storage = installStorage();
  storage.setItem("salvo_demo_workspace_v1", JSON.stringify({ guest: true }));
  await auth.registerAccount({ name: "Ann A", email: "a@test.dev", password: "password123" });
  assert.equal(storage.getItem("salvo_demo_workspace_v1"), null, "new account starts with clean data");
  storage.setItem("salvo_demo_workspace_v1", JSON.stringify({ owner: "A" }));
  auth.logoutAccount();
  assert.equal(storage.getItem("salvo_demo_workspace_v1"), JSON.stringify({ guest: true }), "guest data restored on logout");

  await auth.registerAccount({ name: "Ben B", email: "b@test.dev", password: "password123" });
  assert.equal(storage.getItem("salvo_demo_workspace_v1"), null, "B starts clean");
  storage.setItem("salvo_demo_workspace_v1", JSON.stringify({ owner: "B" }));
  auth.logoutAccount();
  await auth.loginAccount({ email: "a@test.dev", password: "password123" });
  assert.equal(storage.getItem("salvo_demo_workspace_v1"), JSON.stringify({ owner: "A" }), "A data restored on login");
  auth.logoutAccount();
  await auth.loginAccount({ email: "b@test.dev", password: "password123" });
  assert.equal(storage.getItem("salvo_demo_workspace_v1"), JSON.stringify({ owner: "B" }), "B data restored on login");
});

test("deleteAccount requires the password and removes account + data", async () => {
  const storage = installStorage();
  await auth.registerAccount({ name: "Ann", email: "ann@test.dev", password: "password123" });
  storage.setItem("salvo_demo_workspace_v1", JSON.stringify({ owner: "ann" }));
  const wrong = await auth.deleteAccount("nope");
  assert("error" in wrong);
  const ok = await auth.deleteAccount("password123");
  assert("ok" in ok);
  assert.equal(auth.getCurrentUser(), null);
  assert.equal(JSON.parse(storage.getItem(auth.ACCOUNTS_KEY) ?? "[]").length, 0);
  assert.equal(storage.getItem("salvo_demo_workspace_v1"), null);
});


test("resetPasswordWithRecovery and changePassword work with verification", async () => {
  installStorage();
  const reg = await auth.registerAccount({ name: "Ann", email: "ann@test.dev", password: "password123" });
  assert("recoveryCode" in reg);
  const code = reg.recoveryCode;

  const badCode = await auth.resetPasswordWithRecovery("ann@test.dev", "AAAA-AAAA-AAAA", "newpassword123");
  assert("error" in badCode);
  const reset = await auth.resetPasswordWithRecovery("ann@test.dev", code.toLowerCase(), "newpassword123");
  assert("ok" in reset);
  auth.logoutAccount();
  assert("error" in (await auth.loginAccount({ email: "ann@test.dev", password: "password123" })));
  assert("user" in (await auth.loginAccount({ email: "ann@test.dev", password: "newpassword123" })));

  const wrongCurrent = await auth.changePassword("nope", "anotherpass123");
  assert("error" in wrongCurrent);
  const changed = await auth.changePassword("newpassword123", "finalpassword123");
  assert("ok" in changed);
  auth.logoutAccount();
  assert("user" in (await auth.loginAccount({ email: "ann@test.dev", password: "finalpassword123" })));
});
