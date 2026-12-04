import { html as h, icon, dateLabel, localInput } from "./design.mjs";
const field = (label, key, value = "", type = "text", extra = "") =>
  "<label>" +
  label +
  '<input name="' +
  key +
  '" type="' +
  type +
  '" value="' +
  h(value) +
  '" ' +
  extra +
  " required></label>";
const area = (label, key, value = "", extra = "", required = true) =>
  "<label>" +
  label +
  '<textarea name="' +
  key +
  '" rows="3" ' +
  extra +
  (required ? " required>" : ">") +
  h(value) +
  "</textarea></label>";
const select = (label, key, choices, value = "") =>
  "<label>" +
  label +
  '<select name="' +
  key +
  '">' +
  choices
    .map((c) => {
      const [v, n] = Array.isArray(c) ? c : [c, c];
      return (
        '<option value="' +
        h(v) +
        '" ' +
        (v === value ? "selected" : "") +
        ">" +
        h(n) +
        "</option>"
      );
    })
    .join("") +
  "</select></label>";
const group = (...fields) =>
  '<div class="formgrid">' + fields.join("") + "</div>";
const check = (name, label, on = false) =>
  '<label class="check"><input type="checkbox" name="' +
  name +
  '" ' +
  (on ? "checked" : "") +
  ">" +
  label +
  "</label>";
const notes = (s) => '<p class="formnote">' + s + "</p>";
const num = (label, key, v, min, max) =>
  field(
    label,
    key,
    v,
    "number",
    'step="1" min="' + min + '" max="' + max + '"',
  );
export function formSpec(action, key, d, filters) {
  const u = d.user,
    e = d.events.find((x) => x.id === key),
    entry = d.entries.find((x) => x.id === key),
    m = d.matches.find((x) => x.id === key);
  const officials = d.officials.map((x) => [x.id, x.name]);
  let title = "",
    body = "",
    submit = "Save",
    extra = {},
    cmd = action;
  if (action === "login") {
    title = "Sign in to Fieldline";
    submit = "Sign in";
    body =
      (d.demo
        ? '<div class="demobox"><strong>Demo accounts</strong><p>Choose a role to fill its sign-in details.</p><div class="pills">' +
          [
            ["org", "Organizer"],
            ["rep", "Representative"],
            ["official", "Match official"],
            ["official2", "Second official"],
          ]
            .map(
              ([v, t]) =>
                '<button type="button" class="chip" data-demo="' +
                v +
                '">' +
                t +
                "</button>",
            )
            .join("") +
          "</div></div>"
        : "") +
      field(
        "Email address",
        "login",
        "org@fieldline.test",
        "email",
        'autocomplete="username"',
      ) +
      field(
        "Password",
        "password",
        "",
        "password",
        'autocomplete="current-password"',
      ) +
      '<button type="button" class="textlink" data-open-form="register">Create a student account</button>';
  } else if (action === "register") {
    title = "Student registration";
    submit = "Create account";
    body =
      field("Full name", "name", "", "text", 'autocomplete="name" maxlength="100"') +
      field("College", "college", "", "text", 'autocomplete="organization" maxlength="140"') +
      field("Email address", "email", "", "email", 'autocomplete="email" maxlength="200"') +
      field(
        "Password (at least 8 characters)",
        "password",
        "",
        "password",
        'autocomplete="new-password" minlength="8" maxlength="128"',
      ) +
      field(
        "Confirm password",
        "confirmPassword",
        "",
        "password",
        'autocomplete="new-password" minlength="8" maxlength="128"',
      ) +
      '<button type="button" class="textlink" data-open-form="login">Already have an account? Sign in</button>';
  } else if (action === "filters") {
    title = "Filter tournaments";
    submit = "Apply filters";
    body =
      select(
        "Host college",
        "college",
        [["", "All colleges"], ...new Set(d.events.map((x) => x.host))],
        filters.college,
      ) +
      '<label>Event active on<input type="date" name="date" value="' +
      h(filters.date) +
      '"></label><button type="button" class="textlink" data-clear>Clear all filters</button>';
  } else if (action === "publish") {
    title = "Publish tournament";
    submit = "Publish tournament";
    body =
      field("Tournament name", "name") +
      group(
        field("Sport", "sport", "", "text", 'list="sports-list"') +
          '<datalist id="sports-list"><option>Football</option><option>Basketball</option><option>Badminton</option><option>Volleyball</option><option>Cricket</option></datalist>',
        field("Host college", "host", u.college),
      ) +
      field("Venue", "venue") +
      group(
        field("Start date", "start", "", "date"),
        field("End date", "end", "", "date"),
      ) +
      field("Registration deadline", "deadline", "", "date") +
      area("Eligibility rules", "rules") +
      group(
        select("Competition format", "format", ["Knockout", "Round robin"]),
        select("Entry type", "kind", ["Team", "Individual"]),
      ) +
      group(
        num("Minimum roster", "min", 1, 1, 60),
        num("Maximum roster", "max", 11, 1, 60),
      ) +
      '<details class="formdetails"><summary>League points and tie-breaks</summary>' +
      group(
        num("Win points", "win", 3, 0, 50),
        num("Draw points", "draw", 1, 0, 50),
        num("Loss points", "loss", 0, 0, 50),
      ) +
      select("First tie-break", "tie", [
        ["difference", "Score difference"],
        ["scored", "Scores for"],
      ]) +
      "</details>";
  } else if (action === "submitEntry" || action === "editEntry") {
    const ev = e || d.events.find((x) => x.id === entry.event);
    title = entry ? "Edit entry" : "Submit an entry";
    cmd = "submitEntry";
    submit = "Submit for review";
    extra = {
      event: ev.id,
      ...(entry ? { entry: entry.id, version: entry.version } : {}),
    };
    const student = u.role === "student";
    const team = ev.kind === "Team";
    const members = entry?.roster.slice(student ? 1 : 0) || [];
    body =
      notes(h(ev.name) + " · " + h(u.college)) +
      (team ? field("Team name", "name", entry?.name || "", "text", 'maxlength="100"') : "") +
      (student
        ? notes("Entrant: " + h(u.name)) +
          field("Your student ID", "studentId", entry?.roster[0]?.studentId || "", "text", 'maxlength="60"')
        : "");
    if (team || !student) {
      const size = ev.min === ev.max ? String(ev.min) : ev.min + "–" + ev.max;
      body +=
        area(
          student ? "Teammates · one per line" : "Roster · one participant per line",
          "roster",
          members.map((r) => r.studentId + ", " + r.name).join("\n"),
          'placeholder="ST001, Ananya Das"',
          !student || ev.min > 1,
        ) +
        notes(
          "Use student ID, then a comma, then full name. Required roster size: " +
            size +
            (student ? " including you." : "."),
        );
    }
    body += '<div class="notice">' + h(ev.rules) + "</div>";
  } else if (action === "review") {
    title = "Review eligibility";
    submit = "Save decision";
    const ev = d.events.find((x) => x.id === entry.event);
    extra = { entry: entry.id, version: entry.version };
    body =
      notes(h(entry.name) + " · " + h(entry.college) + " · " + h(entry.id)) +
      '<strong>Tournament rules</strong><p class="rules">' +
      h(ev.rules) +
      "</p><strong>Submitted participants</strong><ul>" +
      entry.roster
        .map((r) => "<li>" + h(r.name) + " · " + h(r.studentId) + "</li>")
        .join("") +
      "</ul>" +
      select("Decision", "status", ["Approved", "Returned", "Rejected"]) +
      '<label>Reason for return or rejection<textarea name="reason" rows="3"></textarea></label>';
  } else if (action === "generate") {
    title = "Generate fixtures";
    submit = "Publish fixtures";
    extra = { event: e.id };
    const approved = d.entries.filter(
      (x) => x.event === e.id && x.status === "Approved",
    );
    body =
      notes(
        h(e.name) +
          " · " +
          e.format +
          " · " +
          approved.length +
          " approved entrants. Publishing closes registration.",
      ) +
      "<strong>Seed order</strong>" +
      notes(
        "Number each entrant from 1 to " +
          approved.length +
          ". Seed 1 is the highest seed.",
      ) +
      approved
        .map((x, i) =>
          num(
            h(x.name),
            "seed:" + x.id,
            i + 1,
            1,
            Math.max(1, approved.length),
          ),
        )
        .join("") +
      field("First slot (IST)", "time", e.start + "T09:00", "datetime-local") +
      num("Match duration (minutes)", "minutes", 60, 5, 360) +
      '<label>Specific available slots (optional, IST)<textarea name="slots" rows="2" placeholder="YYYY-MM-DD HH:MM, one slot per line"></textarea></label>' +
      notes(
        "Leave blank to use consecutive slots. Listed start times must provide enough space for every round.",
      ) +
      area("Available venues · one per line", "venues", e.venue) +
      "<fieldset><legend>Available match officials</legend>" +
      d.officials
        .map((o, i) => check("official:" + o.id, h(o.name), i === 0))
        .join("") +
      "</fieldset>";
  } else if (action === "moveMatch") {
    title = "Edit fixture";
    submit = "Save fixture";
    extra = { match: m.id, version: m.version };
    body =
      notes(h(m.home) + " vs " + h(m.away)) +
      field("Start time (IST)", "time", localInput(m.time), "datetime-local") +
      field("Venue", "venue", m.venue) +
      num("Duration (minutes)", "minutes", m.minutes, 5, 360) +
      select("Assigned official", "official", officials, m.official);
  } else if (action === "score" || action === "correct") {
    title = action === "correct" ? "Correct official result" : "Match scoring";
    submit = action === "correct" ? "Record correction" : "Save score";
    extra = { match: m.id, version: m.version };
    body =
      group(
        num(h(m.home), "sa", m.sa, 0, 9999),
        num(h(m.away), "sb", m.sb, 0, 9999),
      ) +
      (action === "correct"
        ? area("Reason for correction", "reason")
        : check("final", "Confirm as the official final result"));
  } else if (action === "preference") {
    title = "Notification preferences";
    submit = "Save preferences";
    body =
      field("Notification email", "email", u.email, "email") +
      check(
        "optIn",
        "Email me when fixtures are published or changed",
        u.optIn,
      ) +
      (u.email.endsWith("@fieldline.test")
        ? check(
            "testFailure",
            "Demo: fail the next fixture email once and retry",
            u.testFailure,
          )
        : "") +
      notes(
        "Demo addresses use the in-app mailbox. Personal email addresses require verification.",
      );
  } else if (action === "verifyAddress") {
    title = "Verify your email";
    submit = "Verify email";
    body = field(
      "Verification code",
      "code",
      "",
      "text",
      'autocomplete="one-time-code"',
    );
  }
  return { title, body, submit, extra, cmd };
}
export function payload(form, spec) {
  const data = new FormData(form);
  const p = { ...spec.extra, ...Object.fromEntries(data) };
  for (const name of [
    "min",
    "max",
    "win",
    "draw",
    "loss",
    "minutes",
    "sa",
    "sb",
  ])
    if (name in p) p[name] = Number(p[name]);
  if ("time" in p) p.time = new Date(p.time + ":00+05:30").toISOString();
  if ("roster" in p)
    p.roster = p.roster
      .split(/\r?\n/)
      .filter((v) => v.trim())
      .map((v) => {
        const ix = v.indexOf(",");
        if (ix < 1)
          throw Error(
            "Use student ID, comma, then full name on each roster line.",
          );
        return {
          studentId: v.slice(0, ix).trim(),
          name: v.slice(ix + 1).trim(),
        };
      });
  if (spec.cmd === "generate") {
    p.slots = String(p.slots || "")
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => {
        if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/.test(v))
          throw Error("Use YYYY-MM-DD HH:MM for each available slot.");
        return new Date(v.replace(" ", "T") + ":00+05:30").toISOString();
      });
    const seeds = [...data.entries()]
      .filter(([k]) => k.startsWith("seed:"))
      .map(([k, n]) => [k.slice(5), Number(n)])
      .sort((a, b) => a[1] - b[1]);
    if (seeds.some((x, i) => x[1] !== i + 1))
      throw Error("Each entrant must have a unique consecutive seed.");
    p.seeds = seeds.map((x) => x[0]);
    p.officials = [...data.keys()]
      .filter((k) => k.startsWith("official:"))
      .map((k) => k.slice(9));
    p.venues = p.venues
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  if (spec.cmd === "register") {
    if (p.password !== p.confirmPassword) throw Error("The passwords must match.");
    delete p.confirmPassword;
  }
  if (spec.cmd === "preference") {
    p.optIn = data.has("optIn");
    p.testFailure = data.has("testFailure");
  }
  if (spec.cmd === "score") p.final = data.has("final");
  return p;
}
