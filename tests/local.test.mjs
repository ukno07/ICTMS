import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
async function boot(dir) {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL("../server.mjs", import.meta.url))],
    {
      env: { ...process.env, PORT: "0", FIELDLINE_DATA: dir },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  const origin = await new Promise((resolve, reject) => {
    child.stdout.on("data", (c) => {
      log += c;
      const m = log.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (m) resolve(m[0]);
    });
    child.on("error", reject);
    child.once("exit", (code) => reject(Error("Server exited " + code)));
  });
  return {
    origin,
    close: async () => {
      const done = once(child, "exit");
      child.kill();
      await done;
    },
  };
}
test("Standalone HTTP app serves all frontend modules and a signed-in session survives restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fieldline-test-"));
  let server = await boot(dir);
  try {
    for (const path of [
      "/",
      "/ui.mjs",
      "/forms.mjs",
      "/pages.mjs",
      "/design.mjs",
      "/fieldline.css",
      "/football.webp",
      "/favicon.svg",
    ])
      assert.equal((await fetch(server.origin + path)).status, 200);
    const login = await fetch(server.origin + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        login: "rep@fieldline.test",
        password: "Fieldline2026!",
      }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];
    await server.close();
    server = await boot(dir);
    const hub = await (
      await fetch(server.origin + "/api/hub", { headers: { cookie } })
    ).json();
    assert.equal(hub.user.role, "representative");
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("Sign-in is throttled after repeated failures and every page carries security headers", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fieldline-test-"));
  const server = await boot(dir);
  const attempt = (password) =>
    fetch(server.origin + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: "rep@fieldline.test", password }),
    });
  try {
    const home = await fetch(server.origin + "/");
    assert.match(home.headers.get("content-security-policy"), /script-src 'self'/);
    assert.equal(home.headers.get("x-frame-options"), "DENY");

    for (let i = 0; i < 5; i++) assert.equal((await attempt("wrong-" + i)).status, 401);
    const blocked = await attempt("Fieldline2026!");
    assert.equal(blocked.status, 429, "correct password is refused during lockout");
    assert.match((await blocked.json()).error, /Too many sign-in attempts/);

    assert.equal((await fetch(server.origin + "/%E0%A4%A")).status, 400);
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("Student registration creates a persistent student account with restricted permissions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fieldline-student-"));
  let server = await boot(dir);
  const password = "Student-demo-test-1";
  const account = {
    name: "  Demo Student  ",
    college: "Techno Main Salt Lake",
    email: " Student@example.org ",
    password,
    role: "organizer",
  };
  const post = (action, body, cookie) =>
    fetch(server.origin + "/api/" + action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });

  try {
    assert.equal((await post("register", { ...account, password: "short" })).status, 422);
    assert.equal((await post("register", { ...account, name: " " })).status, 422);
    assert.equal((await post("register", { ...account, email: "invalid" })).status, 422);
    assert.equal((await post("register", { ...account, email: "org@fieldline.test" })).status, 422);

    const attempts = await Promise.all([
      post("register", account),
      post("register", { ...account, email: "student@EXAMPLE.org" }),
    ]);
    assert.deepEqual(attempts.map((res) => res.status).sort(), [201, 409]);
    const registered = attempts.find((res) => res.status === 201);
    const session = registered.headers.get("set-cookie");
    assert.match(session, /HttpOnly/);
    const cookie = session.split(";")[0];
    const hub = await (
      await fetch(server.origin + "/api/hub", { headers: { cookie } })
    ).json();
    assert.equal(hub.user.role, "student");
    assert.equal(hub.user.name, "Demo Student");
    assert.equal(hub.user.college, account.college);
    assert.equal(hub.user.email, "student@example.org");
    assert.equal(hub.user.verified, false);
    assert.equal(hub.user.optIn, false);
    assert.equal("hash" in hub.user, false);
    assert.equal((await post("publish", {}, cookie)).status, 403);
    assert.equal((await post("submitEntry", {}, cookie)).status, 403);
    assert.equal((await post("score", { match: hub.matches[0].id, version: hub.matches[0].version }, cookie)).status, 403);

    const { workspace } = await import("../public/pages.mjs");
    assert.match(workspace(hub), /Student dashboard/);
    assert.match(workspace(hub), /Find a tournament/);
    assert.doesNotMatch(workspace(hub), /Assigned matches|Publish tournament/);

    await server.close();
    server = await boot(dir);
    const login = await post("login", { login: account.email, password });
    assert.equal(login.status, 200);
    const newCookie = login.headers.get("set-cookie").split(";")[0];
    const saved = await (
      await fetch(server.origin + "/api/hub", { headers: { cookie: newCookie } })
    ).json();
    assert.equal(saved.user.id, hub.user.id);
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
