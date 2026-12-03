import {
  requireThat as check,
  str,
  num,
  date,
  today,
  id,
  role,
  find,
  version,
  normal,
  registration,
} from "./common.mjs";
export function publish(s, u, p) {
  role(u, "organizer");
  const e = {
    id: id("EV"),
    name: str(p.name, "tournament name"),
    sport: str(p.sport, "sport", 50),
    host: str(p.host, "host college"),
    venue: str(p.venue, "venue"),
    rules: str(p.rules, "eligibility rules", 1500),
    start: date(p.start),
    end: date(p.end),
    deadline: date(p.deadline),
    format: p.format,
    kind: p.kind,
    version: 1,
  };
  check(
    e.deadline <= e.start,
    "Registration deadline must be on or before the start date.",
  );
  check(
    e.start >= today() && e.end >= e.start,
    "Choose a future or current start date and a valid end date.",
  );
  check(
    ["Knockout", "Round robin"].includes(e.format) &&
      ["Team", "Individual"].includes(e.kind),
    "Choose a valid competition format and entry type.",
  );
  e.min =
    e.kind === "Individual" ? 1 : num(p.min, "Minimum roster size", 1, 60);
  e.max =
    e.kind === "Individual" ? 1 : num(p.max, "Maximum roster size", e.min, 60);
  e.win = num(p.win, "Win points", 0, 50);
  e.draw = num(p.draw, "Draw points", 0, 50);
  e.loss = num(p.loss, "Loss points", 0, 50);
  check(
    ["difference", "scored"].includes(p.tie),
    "Choose a valid tie-break rule.",
  );
  e.tie = p.tie;
  s.events.unshift(e);
  return { id: e.id, message: "Tournament published." };
}
export function submitEntry(s, u, p) {
  const student = u?.role === "student";
  if (!student) role(u, "representative");
  const e = find(s.events, p.event, "Tournament");
  check(
    registration(s, e) === "Open",
    "Registration is closed for this tournament.",
  );
  const prior = p.entry ? find(s.entries, p.entry, "Entry") : null;
  if (prior) {
    check(
      prior.owner === u.id && prior.event === e.id,
      "This entry belongs to another account.",
      403,
    );
    check(
      ["Pending", "Returned"].includes(prior.status),
      "This entry can no longer be edited.",
    );
    version(prior, p.version);
  } else if (student) {
    check(
      !s.entries.some(
        (entry) =>
          entry.owner === u.id && entry.event === e.id && entry.status !== "Rejected",
      ),
      "You already have an entry for this tournament. Check My entries.",
      409,
    );
  }

  let participants = p.roster;
  if (student) {
    const self = { name: u.name, studentId: p.studentId };
    if (e.kind === "Individual") participants = [self];
    else {
      check(Array.isArray(p.roster), "Enter your teammates' student IDs and names.");
      participants = [self, ...p.roster];
    }
  }
  check(
    Array.isArray(participants) &&
      participants.length >= e.min &&
      participants.length <= e.max,
    "Invalid team size. This event requires " +
      e.min +
      "–" +
      e.max +
      " participant(s).",
  );
  const roster = participants.map((r) => ({
    name: str(r?.name, "participant name", 100),
    studentId: str(r?.studentId, "student ID", 60).toUpperCase(),
  }));
  const used = new Set(
    s.entries
      .filter(
        (x) =>
          x.event === e.id && x.id !== prior?.id && x.status !== "Rejected",
      )
      .flatMap((x) => x.roster.map((r) => normal(r.studentId))),
  );
  for (const r of roster) {
    const key = normal(r.studentId);
    check(
      !used.has(key),
      "Duplicate participant: " + r.studentId + " is already in an entry.",
    );
    used.add(key);
  }
  const name =
    e.kind === "Individual" ? roster[0].name : str(p.name, "team name", 100);
  const entry = prior || {
    id: id("ENT"),
    event: e.id,
    owner: u.id,
    college: u.college,
    version: 0,
  };
  Object.assign(entry, {
    name,
    roster,
    status: "Pending",
    reason: "",
    version: entry.version + 1,
  });
  if (!prior) s.entries.push(entry);
  return {
    id: entry.id,
    message: "Entry " + entry.id + " received · Pending review.",
  };
}
export function review(s, u, p) {
  role(u, "organizer");
  const entry = find(s.entries, p.entry, "Entry");
  version(entry, p.version);
  check(entry.status === "Pending", "Only pending entries can be reviewed.");
  check(
    !s.matches.some((m) => m.event === entry.event),
    "Fixtures have already been published.",
  );
  check(
    ["Approved", "Rejected", "Returned"].includes(p.status),
    "Choose a review decision.",
  );
  entry.reason =
    p.status === "Approved" ? "" : str(p.reason, "decision reason", 800);
  entry.status = p.status;
  entry.version++;
  return { message: "Entry " + p.status.toLowerCase() + "." };
}
