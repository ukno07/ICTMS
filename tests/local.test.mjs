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

test("Students can create accounts, submit entries for review and sign in after restart", async () => {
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
    const individual = hub.events.find((event) => event.kind === "Individual");
    const team = hub.events.find((event) => event.kind === "Team" && event.registration === "Open");
    const closed = hub.events.find((event) => event.registration === "Closed");
    const individualEntry = { event: individual.id, studentId: "STU-1001" };
    assert.equal((await post("submitEntry", { ...individualEntry, event: closed.id }, cookie)).status, 422);
    const submitted = await post("submitEntry", individualEntry, cookie);
    assert.equal(submitted.status, 200);
    const { id } = await submitted.json();
    assert.equal((await post("submitEntry", { ...individualEntry, studentId: "STU-1002" }, cookie)).status, 409);

    const teammates = Array.from({ length: team.min - 1 }, (_, i) => ({
      name: "Teammate " + (i + 1),
      studentId: "TEAM-" + (i + 1),
    }));
    const teamEntry = await post("submitEntry", {
      event: team.id, name: "Student Athletics", studentId: "STU-1001", roster: teammates,
    }, cookie);
    assert.equal(teamEntry.status, 200);

    const orgLogin = await post("login", { login: "org@fieldline.test", password: "Fieldline2026!" });
    assert.equal(orgLogin.status, 200);
    const orgCookie = orgLogin.headers.get("set-cookie").split(";")[0];
    assert.equal((await post("review", { entry: id, version: 1, status: "Returned", reason: "Check student ID" }, orgCookie)).status, 200);
    assert.equal((await post("submitEntry", { ...individualEntry, entry: id, version: 2, studentId: "STU-1003" }, cookie)).status, 200);
    assert.equal((await post("review", { entry: id, version: 3, status: "Approved" }, orgCookie)).status, 200);

    const afterEntry = await (
      await fetch(server.origin + "/api/hub", { headers: { cookie } })
    ).json();
    const savedEntry = afterEntry.entries.find((entry) => entry.id === id);
    assert.equal(savedEntry.status, "Approved");
    assert.equal(savedEntry.name, "Demo Student");
    assert.deepEqual(savedEntry.roster, [{ name: "Demo Student", studentId: "STU-1003" }]);
    assert.equal(afterEntry.entries.find((entry) => entry.name === "Student Athletics").roster.length, team.min);
    const publicHub = await (await fetch(server.origin + "/api/hub")).json();
    assert.equal("roster" in publicHub.entries.find((entry) => entry.id === id), false);
    assert.equal(publicHub.entries.some((entry) => entry.name === "Student Athletics"), false);
    assert.equal((await post("score", { match: hub.matches[0].id, version: hub.matches[0].version }, cookie)).status, 403);

    const { eventPage, workspace } = await import("../public/pages.mjs");
    assert.match(eventPage(hub, individual, "details"), /Enter tournament/);
    assert.match(eventPage(afterEntry, individual, "details"), /View my entry/);
    assert.doesNotMatch(eventPage(hub, closed, "details"), /Enter tournament/);
    assert.match(workspace(afterEntry), /Student dashboard/);
    assert.match(workspace(afterEntry), /Find a tournament/);
    assert.match(workspace(afterEntry), /Student Athletics/);
    assert.match(workspace(afterEntry), /Approved/);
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
    assert.equal(saved.entries.find((entry) => entry.id === id).status, "Approved");
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
