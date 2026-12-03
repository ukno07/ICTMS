import {
  entryName,
  prettyTime,
  id,
  find,
  requireThat as check,
  email,
  sha,
} from "./common.mjs";
export function enqueue(s, user, kind, subject, body) {
  const simulate =
    kind === "fixture" &&
    user.testFailure &&
    user.email.endsWith("@fieldline.test");
  if (simulate) user.testFailure = false;
  s.mail.push({
    simulate,
    id: id("MAIL"),
    user: user.id,
    to: user.email,
    kind,
    subject,
    body,
    attempts: 0,
    status: "Queued",
    next: Date.now(),
    created: new Date().toISOString(),
    error: "",
  });
}
export function notifyFixture(s, m, subject) {
  const event = find(s.events, m.event, "Tournament"),
    side = (entry, from) =>
      entry
        ? entryName(s, entry)
        : "Winner of match " + find(s.matches, from, "Feeder match").ordinal;
  const body =
    event.name +
    " · Match " +
    m.ordinal +
    " · Round " +
    m.round +
    "\n" +
    side(m.a, m.fromA) +
    " vs " +
    side(m.b, m.fromB) +
    "\nVenue: " +
    m.venue +
    "\nStart: " +
    prettyTime(m.time);
  for (const u of s.users.filter((x) => x.optIn && x.verified))
    enqueue(s, u, "fixture", subject + " · " + event.name, body);
}
export async function preference(s, u, p) {
  const address = email(p.email);
  if (address !== u.email) {
    u.email = address;
    u.verified = false;
    delete u.challenge;
  }
  u.optIn = p.optIn === true;
  u.testFailure = u.email.endsWith("@fieldline.test") && p.testFailure === true;
  if (!u.verified && u.optIn) {
    const code = crypto
      .randomUUID()
      .replaceAll("-", "")
      .slice(0, 12)
      .toUpperCase();
    u.challenge = { hash: await sha(code), expires: Date.now() + 900000 };
    enqueue(
      s,
      u,
      "verification",
      "Verify your Fieldline email",
      "Your verification code is " + code + ". It expires in 15 minutes.",
    );
  }
  return {
    message: u.verified
      ? "Notification preferences saved."
      : u.optIn
        ? "Verification email queued. Enter the code from your mailbox."
        : "Preferences saved.",
  };
}
export async function verifyAddress(s, u, p) {
  check(
    u.challenge &&
      u.challenge.expires > Date.now() &&
      (await sha(String(p.code).trim().toUpperCase())) === u.challenge.hash,
    "Invalid or expired verification code.",
  );
  u.verified = true;
  delete u.challenge;
  return { message: "Email address verified." };
}
export async function sendMail(message, env) {
  if (message.to.endsWith("@fieldline.test")) {
    if (message.simulate && message.attempts === 1)
      throw Error("Demo mailbox temporarily unavailable");
    return "Demo mailbox";
  }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM)
    throw Error("Mail provider is not configured");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": message.id,
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.body,
    }),
  });
  if (!r.ok) throw Error("Mail provider returned HTTP " + r.status);
  return "Provider accepted";
}
export async function drain(store, transport, now = Date.now()) {
  for (let i = 0; i < 20; i++) {
    const current = await store.read();
    if (
      !current.state.mail.some(
        (m) =>
          ["Queued", "Retrying", "Sending"].includes(m.status) && m.next <= now,
      )
    )
      return;
    const claim = await store.update((s) => {
      const m = s.mail.find(
        (x) =>
          ["Queued", "Retrying", "Sending"].includes(x.status) && x.next <= now,
      );
      if (!m) return null;
      const user = s.users.find((u) => u.id === m.user);
      if (
        !user ||
        user.email !== m.to ||
        (m.kind === "fixture" && (!user.verified || !user.optIn))
      ) {
        m.status = "Cancelled";
        return { cancelled: true };
      }
      m.status = "Sending";
      m.attempts++;
      m.next = now + 120000;
      m.lease = crypto.randomUUID();
      return { ...m };
    });
    if (!claim) return;
    if (claim.cancelled) continue;
    let via = "",
      error = "";
    try {
      via = await transport(claim);
    } catch (e) {
      error = String(e.message).slice(0, 180);
    }
    await store.update((s) => {
      const m = s.mail.find((x) => x.id === claim.id);
      if (m?.lease !== claim.lease) return;
      m.error = error;
      if (error) {
        m.lastFailure = error;
        m.failedAt = new Date(now).toISOString();
      }
      m.via = via;
      m.status = error ? "Retrying" : "Delivered";
      m.next = error
        ? now + Math.min(3600000, 30000 * 2 ** Math.min(m.attempts - 1, 7))
        : 0;
      delete m.lease;
    });
  }
}
