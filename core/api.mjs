import {
  Problem,
  requireThat as check,
  normal,
  email,
  str,
  registration,
  passwordHash,
  sha,
  entryName,
} from "./common.mjs";
import { publish, submitEntry, review } from "./entries.mjs";
import { generate, moveMatch, score, standings } from "./fixtures.mjs";
import { preference, verifyAddress, drain, sendMail } from "./mail.mjs";
// Sign-in throttling: five failed attempts per login within 15 minutes.
// Kept in process memory, which suits one classroom server or one Worker isolate.
const LOGIN_LIMIT = 5,
  LOGIN_WINDOW = 15 * 60000,
  DUMMY_SALT = "fieldline-unknown-account";
const failures = new Map();
function recordFailure(key) {
  if (failures.size > 5000) failures.clear();
  const t = failures.get(key);
  if (!t || t.until <= Date.now())
    failures.set(key, { count: 1, until: Date.now() + LOGIN_WINDOW });
  else t.count++;
}
const operations = {
  publish,
  submitEntry,
  review,
  generate,
  moveMatch,
  score,
  correct: (s, u, p) => score(s, u, p, true),
  preference,
  verifyAddress,
};
const reply = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
const SESSION_AGE = 8 * 3600000;
function startSession(state, userId, previousToken, token) {
  const now = Date.now();
  state.sessions = state.sessions.filter(
    (session) => session.expires > now && session.token !== previousToken,
  );
  state.sessions.push({ token, user: userId, expires: now + SESSION_AGE });
}

async function studentAccount(input) {
  const login = email(input.email);
  check(!login.endsWith("@fieldline.test"), "Use your own email address.");
  const name = str(input.name, "full name", 100);
  const college = str(input.college, "college name", 140);
  check(
    typeof input.password === "string" &&
      input.password.trim().length >= 8 &&
      input.password.length <= 128,
    "Use a password between 8 and 128 characters.",
  );
  const salt = crypto.randomUUID();
  return {
    id: crypto.randomUUID(),
    role: "student",
    name,
    college,
    login,
    email: login,
    salt,
    hash: await passwordHash(input.password, salt),
    verified: false,
    optIn: false,
  };
}

function userView(u) {
  return u
    ? {
        id: u.id,
        name: u.name,
        role: u.role,
        college: u.college,
        email: u.email,
        verified: u.verified,
        optIn: u.optIn,
        testFailure: !!u.testFailure,
      }
    : null;
}
function view(s, u, env) {
  const org = u?.role === "organizer";
  return {
    user: userView(u),
    demo: !env.FIELDLINE_PASSWORD,
    events: s.events.map((e) => ({
      ...e,
      registration: registration(s, e),
      count: s.entries.filter(
        (x) => x.event === e.id && x.status === "Approved",
      ).length,
      standings: standings(s, e),
    })),
    entries: s.entries
      .filter((x) => org || u?.id === x.owner || x.status === "Approved")
      .map((x) =>
        org || u?.id === x.owner
          ? x
          : {
              id: x.id,
              event: x.event,
              name: x.name,
              college: x.college,
              status: x.status,
            },
      ),
    matches: s.matches.map((m) => ({
      ...m,
      home: m.a
        ? entryName(s, m.a)
        : "Winner of M" + s.matches.find((x) => x.id === m.fromA)?.ordinal,
      away: m.b
        ? entryName(s, m.b)
        : "Winner of M" + s.matches.find((x) => x.id === m.fromB)?.ordinal,
    })),
    officials: s.users
      .filter((u) => u.role === "official")
      .map(({ id, name }) => ({ id, name })),
    audit: s.audit,
    mail: u
      ? s.mail
          .filter((m) => m.user === u.id || (org && m.kind === "fixture"))
          .slice(-100)
          .reverse()
          .map((m) => ({
            id: m.id,
            subject: m.subject,
            body:
              m.kind === "verification" && !m.to.endsWith("@fieldline.test")
                ? "Check your email inbox for your verification code."
                : m.body,
            status: m.status,
            attempts: m.attempts,
            error: m.error,
            lastFailure: m.lastFailure,
            via: m.via,
            time: m.created,
            to: m.to,
          }))
      : [],
  };
}
export async function handle(
  request,
  store,
  env = {},
  background = (promise) => promise.catch(() => {}),
) {
  const url = new URL(request.url),
    path = url.pathname;
  try {
    const token = (request.headers.get("cookie") || "").match(
      /(?:^|;\s*)fl_session=([a-f0-9-]+)/,
    )?.[1];
    const hash = token ? await sha(token) : null;
    const uid = (s) =>
      s.sessions.find((x) => x.token === hash && x.expires > Date.now())?.user;
    const who = (s) => s.users.find((x) => x.id === uid(s));
    const wake = () => background(drain(store, (m) => sendMail(m, env)));
    if (request.method === "GET" && path === "/api/hub") {
      const { state } = await store.read();
      if (
        state.mail.some(
          (m) =>
            ["Retrying", "Queued", "Sending"].includes(m.status) &&
            m.next <= Date.now(),
        )
      )
        wake();
      return reply(view(state, who(state), env));
    }
    check(request.method === "POST", "Unknown endpoint.", 404);
    const origin = request.headers.get("origin");
    check(
      !origin ||
        new URL(origin).host === url.host ||
        new URL(origin).host === request.headers.get("x-forwarded-host"),
      "Unrecognized request origin.",
      403,
    );
    check(
      (request.headers.get("content-type") || "").startsWith(
        "application/json",
      ),
      "Send JSON data.",
      415,
    );
    const raw = await request.text();
    check(raw.length < 64000, "Request is too large.", 413);
    let p;
    try {
      p = JSON.parse(raw);
    } catch {
      throw new Problem("Invalid JSON request.", 400);
    }
    check(
      p && typeof p === "object" && !Array.isArray(p),
      "Invalid request.",
      400,
    );
    const cookie =
      "; Path=/; HttpOnly; SameSite=Lax" +
      (url.protocol === "https:" ? "; Secure" : "");
    if (path === "/api/register") {
      const account = await studentAccount(p);
      const fresh = crypto.randomUUID();
      const digest = await sha(fresh);
      await store.update((s) => {
        check(!who(s), "Sign out to create a student account.", 409);
        check(
          !s.users.some((user) => user.login === account.login),
          "An account already uses this email address. Sign in instead.",
          409,
        );
        s.users.push(account);
        startSession(s, account.id, hash, digest);
      });
      return reply({ message: "Student account created." }, 201, {
        "Set-Cookie": "fl_session=" + fresh + cookie + "; Max-Age=28800",
      });
    }
    if (path === "/api/login") {
      const identifier = normal(p.login);
      const key = identifier === "organiser" ? "org@fieldline.test" : identifier;
      const throttle = failures.get(key);
      check(
        !throttle ||
          throttle.until <= Date.now() ||
          throttle.count < LOGIN_LIMIT,
        "Too many sign-in attempts. Wait 15 minutes and try again.",
        429,
      );
      const { state } = await store.read(),
        u = state.users.find((x) => x.login === key),
        password =
          typeof p.password === "string" && p.password.length <= 256
            ? p.password
            : "",
        // Hash unknown accounts too, so response time does not reveal which emails exist.
        matches =
          (await passwordHash(password, u?.salt ?? DUMMY_SALT)) ===
          (u?.hash ?? "");
      if (!u || !password || !matches) {
        recordFailure(key);
        throw new Problem("Invalid username, email or password.", 401);
      }
      failures.delete(key);
      const fresh = crypto.randomUUID(),
        digest = await sha(fresh);
      await store.update((s) => startSession(s, u.id, hash, digest));
      return reply({ message: "Signed in." }, 200, {
        "Set-Cookie": "fl_session=" + fresh + cookie + "; Max-Age=28800",
      });
    }
    if (path === "/api/logout") {
      await store.update((s) => {
        s.sessions = s.sessions.filter((x) => x.token !== hash);
      });
      return reply({ message: "Signed out." }, 200, {
        "Set-Cookie": "fl_session=" + cookie + "; Max-Age=0",
      });
    }
    const action = path.slice(5);
    check(
      path.startsWith("/api/") && Object.hasOwn(operations, action),
      "Unknown action.",
      404,
    );
    const out = await store.update(async (s) => {
      const user = who(s);
      check(user, "Please sign in to continue.", 401);
      return operations[action](s, user, p);
    });
    wake();
    return reply(out);
  } catch (e) {
    if (!(e instanceof Problem))
      console.error("Fieldline request failed", e.message);
    return reply(
      {
        error:
          e instanceof Problem
            ? e.message
            : "The server could not complete this request.",
      },
      e instanceof Problem ? e.status : 500,
    );
  }
}
