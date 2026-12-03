import {
  requireThat as check,
  str,
  num,
  today,
  id,
  role,
  find,
  version,
  normal,
  entryName,
} from "./common.mjs";
import { notifyFixture } from "./mail.mjs";

function participants(s, m, seen = new Set()) {
  if (seen.has(m.id)) return new Set();
  seen.add(m.id);
  const ids = new Set();
  for (const [side, source] of [
    ["a", "fromA"],
    ["b", "fromB"],
  ]) {
    if (m[side]) {
      const e = find(s.entries, m[side], "Entrant");
      ids.add("entry:" + e.id);
      e.roster.forEach((r) => ids.add("student:" + normal(r.studentId)));
    } else if (m[source])
      for (const key of participants(
        s,
        find(s.matches, m[source], "Feeder match"),
        seen,
      ))
        ids.add(key);
  }
  return ids;
}
const endTime = (m) => Date.parse(m.time) + m.minutes * 60000;
function validateTime(s, e, m) {
  const begin = Date.parse(m.time);
  check(Number.isFinite(begin), "Choose a valid match start time.");
  check(
    today(begin) >= e.start && today(endTime(m) - 1) <= e.end,
    "The entire match must fall within the tournament dates.",
  );
  const ids = participants(s, m);
  for (const other of s.matches) {
    if (other.id === m.id) continue;
    if ([m.fromA, m.fromB].includes(other.id))
      check(
        begin >= endTime(other),
        "A knockout match must start after its feeder matches finish.",
      );
    if ([other.fromA, other.fromB].includes(m.id))
      check(
        endTime(m) <= Date.parse(other.time),
        "A feeder match must finish before the next round.",
      );
    if (begin >= endTime(other) || endTime(m) <= Date.parse(other.time))
      continue;
    check(
      normal(other.venue) !== normal(m.venue),
      "Venue conflict: " + m.venue + " is already booked during this slot.",
    );
    check(
      other.official !== m.official,
      "The selected official is already assigned during this slot.",
    );
    for (const key of participants(s, other))
      check(
        !ids.has(key),
        "Participant conflict: an entrant is already playing during this slot.",
      );
  }
}
export function generate(s, u, p) {
  role(u, "organizer");
  const e = find(s.events, p.event, "Tournament");
  check(
    !s.matches.some((m) => m.event === e.id),
    "Fixtures already exist for this tournament.",
    409,
  );
  check(
    !s.entries.some((x) => x.event === e.id && x.status === "Pending"),
    "Review pending entries before publishing the schedule.",
  );
  const approved = s.entries
    .filter((x) => x.event === e.id && x.status === "Approved")
    .map((x) => x.id);
  check(
    approved.length >= 2 && approved.length <= 32,
    "Generating a schedule requires 2–32 approved entries.",
  );
  check(
    Array.isArray(p.seeds) &&
      p.seeds.length === approved.length &&
      new Set(p.seeds).size === approved.length &&
      p.seeds.every((x) => approved.includes(x)),
    "Seed order must include every approved entry exactly once.",
  );
  check(
    Array.isArray(p.venues) && p.venues.length && p.venues.length <= 16,
    "Enter at least one available venue (maximum 16).",
  );
  const venues = p.venues.map((v) => str(v, "venue"));
  check(
    new Set(venues.map(normal)).size === venues.length,
    "Enter distinct venue names.",
  );
  const officials = p.officials;
  check(
    Array.isArray(officials) &&
      officials.length &&
      new Set(officials).size === officials.length &&
      officials.every((x) =>
        s.users.some((u) => u.id === x && u.role === "official"),
      ),
    "Choose available match officials.",
  );
  const minutes = num(p.minutes, "Slot length", 5, 360),
    span = minutes * 60000;
  let clock = Date.parse(p.time);
  check(Number.isFinite(clock), "Choose a start time.");
  const capacity = Math.min(venues.length, officials.length);
  const slots = p.slots || [];
  check(
    Array.isArray(slots) && slots.length <= 512,
    "Use up to 512 available slot starts.",
  );
  const available = slots.map((x) => Date.parse(x)).sort((a, b) => a - b);
  check(
    available.every(Number.isFinite) &&
      new Set(available).size === available.length,
    "Enter valid, distinct available slot starts.",
  );
  let ordinal = 0;
  const created = [];
  function publishRound(pairs, round) {
    const winners = [];
    let count = 0,
      lastStart = clock;
    for (const [left, right] of pairs) {
      if (!left || !right) {
        winners.push(left || right);
        continue;
      }
      const slot = count % capacity;
      if (slot === 0) {
        const earliest = count === 0 ? clock : lastStart + span;
        lastStart = available.length
          ? available.find((t) => t >= earliest)
          : earliest;
        check(
          Number.isFinite(lastStart),
          "Not enough available time slots to schedule every round.",
        );
      }
      const m = {
        id: id("M"),
        event: e.id,
        ordinal: ++ordinal,
        round,
        a: left.entry || null,
        b: right.entry || null,
        fromA: left.match || null,
        fromB: right.match || null,
        time: new Date(lastStart).toISOString(),
        minutes,
        venue: venues[slot],
        official: officials[slot],
        status: "Scheduled",
        sa: 0,
        sb: 0,
        version: 1,
      };
      validateTime(s, e, m);
      s.matches.push(m);
      created.push(m);
      winners.push({ match: m.id });
      count++;
    }
    if (count) clock = lastStart + span;
    return winners;
  }
  const order = p.seeds.map((entry) => ({ entry }));
  if (e.format === "Round robin") {
    if (order.length % 2) order.push(null);
    for (let round = 1; round < order.length; round++) {
      publishRound(
        order
          .slice(0, order.length / 2)
          .map((x, i) => [x, order[order.length - 1 - i]]),
        round,
      );
      order.splice(1, 0, order.pop());
    }
  } else {
    const size = 2 ** Math.ceil(Math.log2(order.length));
    let ranks = [1, 2];
    while (ranks.length < size) {
      const n = ranks.length * 2 + 1;
      ranks = ranks.flatMap((i) => [i, n - i]);
    }
    let field = ranks.map((i) => order[i - 1] || null),
      round = 1;
    while (field.length > 1) {
      const pairs = [];
      for (let i = 0; i < field.length; i += 2)
        pairs.push([field[i], field[i + 1]]);
      field = publishRound(pairs, round++);
    }
  }
  created.forEach((m) => notifyFixture(s, m, "Fixture published"));
  return {
    message: created.length + " fixtures published. Registration is closed.",
  };
}
export function moveMatch(s, u, p) {
  role(u, "organizer");
  const m = find(s.matches, p.match, "Match");
  version(m, p.version);
  check(m.status === "Scheduled", "Only a scheduled match can be moved.");
  check(
    s.users.some((u) => u.id === p.official && u.role === "official"),
    "Choose a match official.",
  );
  const time = Date.parse(p.time);
  check(Number.isFinite(time), "Choose a valid start time.");
  const changed = {
    ...m,
    time: new Date(time).toISOString(),
    venue: str(p.venue, "venue"),
    official: p.official,
    minutes: num(p.minutes, "Slot length", 5, 360),
  };
  validateTime(s, find(s.events, m.event, "Tournament"), changed);
  const notify = changed.time !== m.time || changed.venue !== m.venue;
  Object.assign(m, changed, { version: m.version + 1 });
  if (notify) notifyFixture(s, m, "Fixture updated");
  return { message: "Fixture updated." };
}
export function score(s, u, p, correct = false) {
  const m = find(s.matches, p.match, "Match"),
    e = find(s.events, m.event, "Tournament");
  version(m, p.version);
  if (correct) {
    role(u, "organizer");
    check(m.status === "Final", "Only a confirmed result can be corrected.");
  } else {
    role(u, "official");
    check(
      m.official === u.id,
      "Only the assigned official can score this match.",
      403,
    );
    check(m.status !== "Final", "This result has already been confirmed.");
  }
  check(m.a && m.b, "Wait for both knockout opponents to be confirmed.");
  const sa = num(p.sa, "First score"),
    sb = num(p.sb, "Second score"),
    final = correct || p.final === true;
  if (final && e.format === "Knockout")
    check(sa !== sb, "Resolve the knockout tie before confirming.");
  const auditReason = correct ? str(p.reason, "correction reason", 800) : "";
  if (final && e.format === "Knockout") {
    const winner = sa > sb ? m.a : m.b;
    for (const n of s.matches.filter(
      (x) => x.fromA === m.id || x.fromB === m.id,
    )) {
      const side = n.fromA === m.id ? "a" : "b";
      if (n[side] !== winner) {
        check(
          n.status === "Scheduled" && Date.parse(n.time) > Date.now(),
          "This correction would change a participant in a match that has already started.",
          409,
        );
        n[side] = winner;
        n.version++;
        validateTime(s, e, n);
        if (n.a && n.b) notifyFixture(s, n, "Opponents confirmed");
      }
    }
  }
  if (correct)
    s.audit.unshift({
      id: id("LOG"),
      match: m.id,
      event: e.id,
      actor: u.name,
      time: new Date().toISOString(),
      reason: auditReason,
      before: [m.sa, m.sb],
      after: [sa, sb],
    });
  Object.assign(m, {
    sa,
    sb,
    status: final ? "Final" : "Live",
    version: m.version + 1,
  });
  return {
    message: correct
      ? "Correction recorded."
      : final
        ? "Official result confirmed."
        : "Live score updated.",
  };
}
export function standings(s, e) {
  if (e.format !== "Round robin") return [];
  const rows = new Map(
    s.entries
      .filter((x) => x.event === e.id && x.status === "Approved")
      .map((x) => [
        x.id,
        {
          id: x.id,
          name: x.name,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          points: 0,
          scored: 0,
          difference: 0,
        },
      ]),
  );
  for (const m of s.matches.filter(
    (m) => m.event === e.id && m.status === "Final",
  )) {
    for (const [id, a, b] of [
      [m.a, m.sa, m.sb],
      [m.b, m.sb, m.sa],
    ]) {
      const r = rows.get(id);
      if (!r) continue;
      r.played++;
      r.scored += a;
      r.difference += a - b;
      if (a > b) {
        r.won++;
        r.points += e.win;
      } else if (a === b) {
        r.drawn++;
        r.points += e.draw;
      } else {
        r.lost++;
        r.points += e.loss;
      }
    }
  }
  const keys =
    e.tie === "scored"
      ? ["points", "scored", "difference"]
      : ["points", "difference", "scored"];
  return [...rows.values()].sort((a, b) => {
    for (const key of keys) if (a[key] !== b[key]) return b[key] - a[key];
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  });
}
