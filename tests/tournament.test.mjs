import test from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../core/seed.mjs";
import { repository } from "../core/store.mjs";
import { handle } from "../core/api.mjs";
import { publish, submitEntry, review } from "../core/entries.mjs";
import { generate, moveMatch, score, standings } from "../core/fixtures.mjs";
import {
  notifyFixture,
  drain,
  sendMail,
  preference,
  verifyAddress,
} from "../core/mail.mjs";
import { today, registration } from "../core/common.mjs";
import { tournamentList, eventPage } from "../public/pages.mjs";
const base = await initialState();
const clone = () => structuredClone(base);
const org = (s) => s.users[0],
  rep = (s) => s.users[1],
  off = (s) => s.users[2],
  football = (s) => s.events[0],
  hoops = (s) => s.events[1];
const entry = (s, i = 1) => ({
  event: s.events[2].id,
  name: "Singles",
  roster: [{ studentId: "S-" + i, name: "Entrant " + i }],
});
function memory(s = clone()) {
  let row = { revision: 0, payload: JSON.stringify(s) };
  return repository({
    get: () => ({ ...row }),
    init: () => {},
    save: (rev, payload) => {
      if (rev !== row.revision) return false;
      row = { revision: rev + 1, payload };
      return true;
    },
  });
}
const schedule = (s, e = football(s)) => ({
  event: e.id,
  seeds: s.entries
    .filter((x) => x.event === e.id && x.status === "Approved")
    .map((x) => x.id),
  venues: [e.venue],
  officials: ["official"],
  time: e.start + "T09:00:00+05:30",
  minutes: 60,
});
function fixture(s) {
  generate(s, org(s), schedule(s));
  return s.matches.filter((m) => m.event === football(s).id);
}
const stamp = (m, sa, sb, final = true) => ({
  match: m.id,
  version: m.version,
  sa,
  sb,
  final,
});
const request = (store, path, p, cookie = "", env = {}) =>
  handle(
    new Request("http://localhost/api/" + path, {
      method: p ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie },
      ...(p ? { body: JSON.stringify(p) } : {}),
    }),
    store,
    env,
    async (p) => {
      await p;
    },
  );
test("FR1 invalid credentials, valid sign-in, logout and anonymous access", async () => {
  const store = memory();
  assert.equal(
    (
      await request(store, "login", {
        login: "org@fieldline.test",
        password: "wrong",
      })
    ).status,
    401,
  );
  const r = await request(store, "login", {
      login: "org@fieldline.test",
      password: "Fieldline2026!",
    }),
    cookie = r.headers.get("set-cookie").split(";")[0];
  assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie"), /HttpOnly/);
  assert.equal(
    (await (await request(store, "hub", null, cookie)).json()).user.role,
    "organizer",
  );
  await request(store, "logout", {}, cookie);
  assert.equal((await request(store, "publish", {}, cookie)).status, 401);
});
test("FR1 anonymous hub hides credentials, pending rosters and enrollment identifiers", async () => {
  const s = clone();
  submitEntry(s, rep(s), entry(s));
  const v = await (await request(memory(s), "hub")).json();
  assert.equal(v.user, null);
  assert.equal(v.entries.length, 8);
  assert.doesNotMatch(
    JSON.stringify(v),
    /studentId|"hash"|DEMO-001|@fieldline.test/,
  );
});
test("FR1 unauthorized representative cannot publish or score", () => {
  const s = clone();
  assert.throws(() => publish(s, rep(s), {}), /permission/);
  assert.throws(
    () => score(s, rep(s), stamp(s.matches[0], 2, 1)),
    /permission/,
  );
});
test("FR2 publication validates eligibility, deadline and end date", () => {
  const s = clone(),
    e = football(s);
  assert.throws(() => publish(s, org(s), { ...e, rules: " " }), /eligibility/);
  assert.throws(
    () =>
      publish(s, org(s), {
        ...e,
        deadline: today(Date.parse(e.start) + 86400000),
      }),
    /deadline/,
  );
  assert.throws(
    () => publish(s, org(s), { ...e, end: e.deadline }),
    /end date/,
  );
  assert.ok(publish(s, org(s), { ...e, name: "Regional Cup" }).id);
});
test("FR2 public directory filters combine sport, college, date and search", async () => {
  const d = await (await request(memory(), "hub")).json(),
    e = d.events[2];
  const html = tournamentList(
    d,
    { q: "badminton", sport: e.sport, college: e.host, date: e.end },
    true,
  );
  assert.match(html, /Inter-College Badminton Open/);
  assert.doesNotMatch(html, /Varsity Football Cup/);
  assert.match(
    tournamentList(d, { date: "2000-01-01" }, true),
    /No tournaments/,
  );
  assert.match(eventPage(d, e, "details"), /Current students/);
});
test("FR3 individual entry gets a receipt and pending status", () => {
  const s = clone(),
    out = submitEntry(s, rep(s), entry(s));
  assert.match(out.id, /ENT-/);
  const r = s.entries.at(-1);
  assert.equal(r.status, "Pending");
  assert.equal(r.name, "Entrant 1");
  assert.equal(r.college, rep(s).college);
});
test("FR3 rejects late entry, invalid roster counts, duplicate and repeated IDs", () => {
  const s = clone(),
    p = entry(s);
  assert.throws(
    () => submitEntry(s, rep(s), { ...p, event: hoops(s).id }),
    /closed/,
  );
  assert.throws(
    () => submitEntry(s, rep(s), { ...p, event: football(s).id }),
    /size/,
  );
  submitEntry(s, rep(s), p);
  assert.throws(() => submitEntry(s, rep(s), p), /Duplicate/);
  assert.throws(
    () =>
      submitEntry(s, rep(s), {
        ...p,
        event: football(s).id,
        roster: Array(5).fill(p.roster[0]),
      }),
    /Duplicate/,
  );
});
test("FR3 team submission stores every roster member", () => {
  const s = clone(),
    p = {
      name: "New team",
      event: football(s).id,
      roster: Array.from({ length: 5 }, (_, i) => ({
        studentId: "LAB-" + i,
        name: "Player " + i,
      })),
    };
  submitEntry(s, rep(s), p);
  assert.deepEqual(s.entries.at(-1).roster, p.roster);
});
test("FR4 review returns with reason, resubmission increments version, stale decision fails", () => {
  const s = clone();
  const r = submitEntry(s, rep(s), entry(s)),
    v = 1;
  assert.throws(
    () => review(s, org(s), { entry: r.id, version: v, status: "Returned" }),
    /reason/,
  );
  review(s, org(s), {
    entry: r.id,
    version: v,
    status: "Returned",
    reason: "Correct student ID",
  });
  submitEntry(s, rep(s), { ...entry(s, 9), entry: r.id, version: 2 });
  assert.throws(
    () => review(s, org(s), { entry: r.id, version: v, status: "Approved" }),
    /changed/,
  );
  review(s, org(s), { entry: r.id, version: 3, status: "Approved" });
  assert.equal(s.entries.at(-1).status, "Approved");
});
test("FR4 concurrent reviewers cannot both commit a decision", async () => {
  const s = clone(),
    r = submitEntry(s, rep(s), entry(s));
  const store = memory(s);
  const writes = await Promise.allSettled(
    ["Approved", "Rejected"].map((status) =>
      store.update((st) =>
        review(st, org(st), {
          entry: r.id,
          version: 1,
          status,
          reason: "Roster ineligible",
        }),
      ),
    ),
  );
  assert.equal(writes.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(
    writes.find((x) => x.status === "rejected").reason.message,
    /changed/,
  );
});
test("FR5 generates seeded knockout rounds and closes registrations", () => {
  const s = clone(),
    en = schedule(s),
    ms = fixture(s);
  assert.equal(ms.length, 3);
  assert.equal(ms[0].a, en.seeds[0]);
  assert.equal(ms[0].b, en.seeds[3]);
  assert.equal(ms[2].fromA, ms[0].id);
  assert.equal(registration(s, football(s)), "Closed");
  assert.throws(() => generate(s, org(s), en), /already/);
});
test("FR5 handles a bye without dummy opponents, generates unique round-robin pairs", () => {
  for (const fmt of ["Knockout", "Round robin"]) {
    const s = clone(),
      e = football(s);
    e.format = fmt;
    s.entries = s.entries.filter((x) => x.id !== "FB-IEM-01");
    const ms = fixture(s);
    assert.equal(ms.length, fmt === "Round robin" ? 3 : 2);
    if (fmt === "Round robin")
      assert.equal(new Set(ms.map((m) => [m.a, m.b].sort().join())).size, 3);
    else assert.ok(ms[1].a || ms[1].b);
  }
});
test("FR5 rejects invalid seeds and pending entrants", () => {
  const s = clone(),
    p = schedule(s);
  assert.throws(
    () =>
      generate(s, org(s), {
        ...p,
        seeds: [p.seeds[0], ...p.seeds.slice(0, 3)],
      }),
    /Seed order/,
  );
  s.entries[0].status = "Pending";
  assert.throws(() => generate(s, org(s), p), /pending/);
});
test("FR5 detects overlapping venues, officials, shared student IDs and feeder dependencies", () => {
  const s = clone(),
    ms = fixture(s),
    [a, b, final] = ms,
    p = {
      match: b.id,
      version: b.version,
      venue: a.venue,
      time: a.time,
      minutes: b.minutes,
      official: "official2",
    };
  assert.throws(() => moveMatch(s, org(s), p), /Venue conflict/);
  assert.throws(
    () =>
      moveMatch(s, org(s), {
        ...p,
        official: a.official,
        venue: "Spare court",
      }),
    /official is already/,
  );
  const heroEntry = s.entries.find((x) => x.id === a.a),
    opp = s.entries.find((x) => x.id === b.a);
  opp.roster[0].studentId = heroEntry.roster[0].studentId;
  assert.throws(
    () => moveMatch(s, org(s), { ...p, venue: "Spare court" }),
    /Participant conflict/,
  );
  assert.throws(
    () =>
      moveMatch(s, org(s), {
        ...p,
        match: final.id,
        version: final.version,
        venue: "Spare court",
      }),
    /feeder/,
  );
});
test("FR5 invalid schedule rolls back fixtures and mail together", async () => {
  const s = clone(),
    store = memory(s),
    e = football(s);
  const p = { ...schedule(s), time: e.end + "T23:50:00+05:30", minutes: 10 };
  await assert.rejects(
    store.update((st) => generate(st, org(st), p)),
    /tournament dates/,
  );
  const after = (await store.read()).state;
  assert.equal(after.matches.length, s.matches.length);
  assert.equal(after.mail.length, 0);
});
test("FR6 restricts assigned official, rejects negative or fractional scores and unresolved ties", () => {
  const s = clone(),
    [m] = fixture(s);
  assert.throws(() => score(s, s.users[3], stamp(m, 2, 1)), /assigned/);
  for (const v of [-1, 1.5, "1"])
    assert.throws(() => score(s, off(s), stamp(m, v, 1)), /whole number/);
  assert.throws(() => score(s, off(s), stamp(m, 1, 1)), /tie/);
  score(s, off(s), stamp(m, 1, 1, false));
  assert.equal(m.status, "Live");
  score(s, off(s), stamp(m, 2, 1));
  assert.equal(m.status, "Final");
});
test("FR7 bracket advances correctly and blocks a winner-changing correction after next round starts", () => {
  const s = clone(),
    [a, b, f] = fixture(s);
  score(s, off(s), stamp(a, 2, 1));
  score(s, off(s), stamp(b, 3, 1));
  assert.equal(f.a, a.a);
  score(s, org(s), { ...stamp(a, 0, 3), reason: "Signed sheet" }, true);
  assert.equal(f.a, a.b);
  assert.equal(s.audit.length, 1);
  score(s, off(s), stamp(f, 0, 0, false));
  assert.throws(
    () =>
      score(s, org(s), { ...stamp(a, 3, 1), reason: "Second review" }, true),
    /already started/,
  );
});
test("FR7 league uses configured points, correction audit and confirmed results only", () => {
  const s = clone(),
    e = hoops(s),
    m = s.matches[0];
  e.win = 5;
  e.draw = 2;
  e.loss = 1;
  score(s, off(s), stamp(m, 50, 50, false));
  let r = standings(s, e).find((x) => x.id === m.a);
  assert.equal(r.played, 0);
  score(s, off(s), stamp(m, 50, 50));
  assert.equal(standings(s, e).find((x) => x.id === m.a).points, 2);
  score(s, org(s), { ...stamp(m, 55, 50), reason: "Score sheet" }, true);
  r = standings(s, e).find((x) => x.id === m.a);
  assert.equal(r.points, 5);
  assert.equal(r.difference, 5);
  assert.deepEqual(s.audit[0].before, [50, 50]);
});
test("FR8 opt-in and verified address gate notifications; rescheduling sends updated time and venue", () => {
  const s = clone();
  s.users[3].optIn = true;
  s.users[3].verified = false;
  const [m] = fixture(s);
  assert.equal(s.mail.length, 3);
  assert.ok(s.mail.every((x) => x.to === rep(s).email));
  moveMatch(s, org(s), {
    match: m.id,
    version: m.version,
    venue: "New Field",
    official: m.official,
    time: m.time,
    minutes: 30,
  });
  assert.match(s.mail.at(-1).body, /New Field/);
  assert.match(s.mail.at(-1).body, /IST/);
  assert.match(s.mail.at(-1).subject, /updated/);
});
test("FR8 email verification checks proof before enabling fixture mail", async () => {
  const s = clone(),
    u = rep(s);
  await preference(s, u, { email: "demo-new@fieldline.test", optIn: true });
  assert.equal(u.verified, false);
  await assert.rejects(verifyAddress(s, u, { code: "invalid" }), /Invalid/);
  const code = s.mail[0].body.match(/code is ([A-F0-9]+)/)[1];
  await verifyAddress(s, u, { code });
  assert.equal(u.verified, true);
});
test("FR8 transient delivery failure is recorded and retries once due", async () => {
  const s = clone(),
    u = rep(s);
  u.testFailure = true;
  notifyFixture(s, s.matches[0], "Fixture updated");
  const store = memory(s),
    now = Date.now() + 1;
  await drain(store, (m) => sendMail(m, {}), now);
  let mail = (await store.read()).state.mail[0];
  assert.equal(mail.status, "Retrying");
  assert.equal(mail.attempts, 1);
  await drain(store, (m) => sendMail(m, {}), mail.next - 1);
  assert.equal((await store.read()).state.mail[0].attempts, 1);
  await drain(store, (m) => sendMail(m, {}), mail.next);
  mail = (await store.read()).state.mail[0];
  assert.equal(mail.status, "Delivered");
  assert.equal(mail.attempts, 2);
  assert.match(mail.lastFailure, /temporarily/);
});
test("FR8 two workers deliver one claimed notification; unsubscribe cancels pending delivery", async () => {
  const s = clone();
  notifyFixture(s, s.matches[0], "Fixture updated");
  const store = memory(s);
  let sent = 0;
  await Promise.all(
    [1, 2].map(() =>
      drain(store, async () => {
        sent++;
        return "Test";
      }),
    ),
  );
  assert.equal(sent, 1);
  await store.update((st) => {
    notifyFixture(st, st.matches[0], "Update");
    rep(st).optIn = false;
  });
  await drain(store, async () => {
    sent++;
    return "Test";
  });
  assert.equal(sent, 1);
  assert.equal((await store.read()).state.mail.at(-1).status, "Cancelled");
});
test("FR8 real addresses require provider configuration", async () => {
  await assert.rejects(
    sendMail({ to: "test@example.org" }, {}),
    /not configured/,
  );
});

test("FR5 explicitly available slots skip breaks and reject an undersupplied calendar", async () => {
  const s = clone(),
    p = schedule(s),
    day = football(s).start;
  p.slots = ["09:00", "12:00", "16:00"].map((t) => day + "T" + t + ":00+05:30");
  const store = memory(s);
  await assert.rejects(
    store.update((st) =>
      generate(st, org(st), { ...p, slots: p.slots.slice(0, 2) }),
    ),
    /Not enough/,
  );
  generate(s, org(s), p);
  assert.deepEqual(
    s.matches.filter((m) => m.event === p.event).map((m) => Date.parse(m.time)),
    p.slots.map(Date.parse),
  );
});
