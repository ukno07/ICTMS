import {
  html as h,
  icon,
  sportCode,
  sportMark,
  dateLabel,
  timeLabel,
  dateRange,
  badge,
  btn,
  eventUrl,
  quiet,
  crest,
} from "./design.mjs";
export function tournamentList(d, f, full = false) {
  const items = d.events.filter(
    (e) =>
      (!f.sport || e.sport === f.sport) &&
      (!f.college || e.host === f.college) &&
      (!f.date || (e.start <= f.date && e.end >= f.date)) &&
      (!f.q ||
        [e.name, e.sport, e.host]
          .join(" ")
          .toLowerCase()
          .includes(f.q.toLowerCase())),
  );
  return (
    '<div class="tablebox"><div class="tablehead tournaments"><span>Tournament</span><span>Dates</span><span>Registration</span><span></span></div>' +
    (items.length
      ? items
          .slice(0, full ? 1000 : 4)
          .map(
            (e) =>
              '<a class="trow tournaments" href="' +
              eventUrl(e.id) +
              '"><div class="entity">' +
              sportMark(e.sport) +
              "<div><strong>" +
              h(e.name) +
              "</strong><small>" +
              h(e.host) +
              '</small></div></div><span class="datecell">' +
              dateRange(e) +
              "</span><span>" +
              badge(e.registration) +
              "</span>" +
              icon("chev", 16) +
              "</a>",
          )
          .join("")
      : quiet("No tournaments match these filters.")) +
    "</div>"
  );
}
function opts(list, sel) {
  return list
    .map(
      (v) =>
        "<option " + (v === sel ? "selected" : "") + ">" + h(v) + "</option>",
    )
    .join("");
}
export function directory(d, f, full) {
  return (
    '<section class="directory"><div class="sectop"><div><div class="eyebrow">Event directory</div><h2>' +
    (full ? "All tournaments" : "Tournaments") +
    "</h2></div>" +
    (!full
      ? '<a class="textlink" href="#tournaments">View all tournaments</a>'
      : "") +
    '</div><div class="tools"><label class="searchbox">' +
    icon("search") +
    '<input id="search" aria-label="Search tournaments" placeholder="Search tournaments or colleges" value="' +
    h(f.q) +
    '"></label><select id="sport" aria-label="Filter by sport"><option value="">All sports</option>' +
    opts([...new Set(d.events.map((e) => e.sport))], f.sport) +
    '</select><button class="btn filterbtn" data-action="filters">' +
    icon("filter") +
    "Filters" +
    (f.date || f.college ? " •" : "") +
    '</button></div><div id="event-list">' +
    tournamentList(d, f, full) +
    "</div></section>"
  );
}
function card(m, d) {
  const e = d.events.find((x) => x.id === m.event);
  return (
    '<a class="scorecard" href="' +
    eventUrl(e.id) +
    '/fixtures"><div class="scoretop">' +
    badge(m.status) +
    "<small>" +
    h(e.sport) +
    '</small></div><div class="sportline">' +
    h(e.name) +
    '</div><div class="scoreline">' +
    crest(m.home, 0) +
    "<strong>" +
    h(m.home) +
    "</strong><b>" +
    m.sa +
    '</b></div><div class="scoreline">' +
    crest(m.away, 1) +
    "<strong>" +
    h(m.away) +
    "</strong><b>" +
    m.sb +
    '</b></div><div class="cardfoot">' +
    icon("pin", 14) +
    h(m.venue) +
    "</div></a>"
  );
}
export function overview(d, f) {
  const e = d.events.find((e) => e.id === "varsity-cup") || d.events[0],
    live =
      d.matches.find((m) => m.status === "Live") ||
      d.matches.find((m) => m.status === "Final");
  return (
    '<div class="intro"><div><div class="eyebrow"><span class="eyeline"></span>Competition overview</div><h1>Tournament hub<span class="period">.</span></h1><p>Your courtside view of inter-college sport.</p></div><div class="datestamp">' +
    icon("calendar") +
    dateLabel(new Date().toISOString(), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }) +
    '</div></div><div class="featuregrid"><article class="hero"><div class="hero-in"><div class="featured">' +
    icon("flag", 15) +
    "Featured tournament</div><h2>" +
    h(e.name) +
    '</h2><div class="hero-meta"><span>' +
    icon("calendar", 16) +
    dateRange(e) +
    "</span><span>" +
    icon("pin", 16) +
    h(e.venue) +
    '</span></div><a class="btn lime" href="' +
    eventUrl(e.id) +
    '">View tournament</a></div></article><section class="board"><div class="boardhead"><span>' +
    icon("broadcast", 19) +
    'Scoreboard</span><a href="#matches" class="textlink">View all</a></div>' +
    (live ? card(live, d) : quiet("Live results will appear here.")) +
    "</section></div>" +
    directory(d, f, false)
  );
}
export function fixtureRows(d, matches, u, controls = true) {
  return matches.length
    ? matches
        .slice()
        .sort((a, b) => a.time.localeCompare(b.time) || a.ordinal - b.ordinal)
        .map((m) => {
          const e = d.events.find((e) => e.id === m.event),
            act = !controls
              ? ""
              : u?.role === "organizer"
                ? m.status === "Scheduled"
                  ? btn("Edit fixture", "moveMatch", m.id, "btn small")
                  : m.status === "Final"
                    ? btn("Correct result", "correct", m.id, "btn small")
                    : ""
                : u?.role === "official" &&
                    m.official === u.id &&
                    m.status !== "Final" &&
                    m.a &&
                    m.b
                  ? btn("Score match", "score", m.id, "btn small primary")
                  : "";
          return (
            '<article class="fixture"><div class="fixturetop"><span>' +
            h(e.name) +
            " · R" +
            m.round +
            " / M" +
            m.ordinal +
            "</span>" +
            badge(m.status) +
            '</div><div class="versus"><strong>' +
            h(m.home) +
            "</strong><b>" +
            (m.status === "Scheduled" ? "vs" : m.sa + " : " + m.sb) +
            "</b><strong>" +
            h(m.away) +
            '</strong></div><div class="fixbottom"><small>' +
            icon("clock", 14) +
            dateLabel(m.time) +
            " · " +
            timeLabel(m.time) +
            " IST · " +
            h(m.venue) +
            " · " +
            h(d.officials.find((x) => x.id === m.official)?.name) +
            "</small>" +
            act +
            "</div></article>"
          );
        })
        .join("")
    : quiet("No fixtures have been published here yet.");
}
export function eventPage(d, e, tab) {
  const u = d.user,
    ms = d.matches.filter((x) => x.event === e.id),
    approved = d.entries.filter(
      (x) => x.event === e.id && x.status === "Approved",
    );
  let body = "";
  if (tab === "fixtures")
    body = "<h2>Fixtures & scores</h2>" + fixtureRows(d, ms, u);
  else if (tab === "standings") {
    body =
      e.format === "Knockout"
        ? "<h2>Knockout bracket</h2>" +
          ([...new Set(ms.map((m) => m.round))]
            .map(
              (r) =>
                "<h3>Round " +
                r +
                "</h3>" +
                fixtureRows(
                  d,
                  ms.filter((m) => m.round === r),
                  u,
                  false,
                ),
            )
            .join("") ||
            quiet("The bracket appears when fixtures are published."))
        : "<h2>League standings</h2><p>Win " +
          e.win +
          " · Draw " +
          e.draw +
          " · Loss " +
          e.loss +
          " · First tie-break: " +
          (e.tie === "difference" ? "score difference" : "scores for") +
          '</p><div class="scroll"><table><thead><tr><th>Rank</th><th>Entrant</th><th>Played</th><th>Won</th><th>Drawn</th><th>Lost</th><th>Diff.</th><th>Points</th></tr></thead><tbody>' +
          e.standings
            .map(
              (r, i) =>
                "<tr><td>" +
                (i + 1) +
                "</td><td>" +
                h(r.name) +
                "</td><td>" +
                r.played +
                "</td><td>" +
                r.won +
                "</td><td>" +
                r.drawn +
                "</td><td>" +
                r.lost +
                "</td><td>" +
                r.difference +
                "</td><td><b>" +
                r.points +
                "</b></td></tr>",
            )
            .join("") +
          "</tbody></table></div>";
    const logs = d.audit.filter((x) => x.event === e.id);
    if (logs.length)
      body +=
        "<h3>Result corrections</h3>" +
        logs
          .map(
            (x) =>
              '<p class="notice">' +
              h(x.match) +
              " · " +
              x.before.join("–") +
              " → " +
              x.after.join("–") +
              " · " +
              h(x.reason) +
              " · " +
              h(x.actor) +
              "</p>",
          )
          .join("");
  } else
    body =
      '<div class="detailgrid"><div><h2>Event details</h2><dl>' +
      [
        ["Host college", e.host],
        ["Venue", e.venue],
        ["Tournament dates", dateRange(e)],
        [
          "Entry deadline",
          dateLabel(e.deadline, {
            day: "numeric",
            month: "long",
            year: "numeric",
          }) + " · IST",
        ],
        ["Format", e.format],
        [
          "Entry type",
          e.kind +
            " · " +
            e.min +
            (e.min === e.max ? "" : "–" + e.max) +
            " participant(s)",
        ],
      ]
        .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + h(v) + "</dd></div>")
        .join("") +
      '</dl></div><div><h2>Eligibility rules</h2><p class="rules">' +
      h(e.rules) +
      "</p><h3>Approved entrants (" +
      approved.length +
      ")</h3>" +
      (approved
        .map(
          (x) =>
            '<p class="entrant">' + icon("person", 15) + h(x.name) + "</p>",
        )
        .join("") || quiet("No approved entrants yet.")) +
      "</div></div>";
  const studentEntry = u?.role === "student" &&
    d.entries.findLast((x) => x.event === e.id && x.owner === u.id && x.status !== "Rejected");
  let entryAction = "";
  if (studentEntry) {
    entryAction = e.registration === "Open" && ["Pending", "Returned"].includes(studentEntry.status)
      ? btn("Edit my entry", "editEntry", studentEntry.id, "btn primary")
      : '<a class="btn" href="#workspace">View my entry</a>';
  } else if (e.registration === "Open" && (!u || ["student", "representative"].includes(u.role))) {
    entryAction = btn(
      u?.role === "student" ? "Enter tournament" : u ? "Submit entry" : "Sign in to enter",
      u ? "submitEntry" : "login",
      e.id,
      "btn primary",
    );
  }
  return (
    '<a class="back" href="#tournaments">' +
    icon("back", 14) +
    'Tournament directory</a><div class="pagehead"><div><div class="eyebrow">' +
    h(e.sport) +
    " · " +
    h(e.format) +
    "</div><h1>" +
    h(e.name) +
    "</h1><p>" +
    h(e.host) +
    " &nbsp; " +
    badge(e.registration) +
    "</p></div>" +
    entryAction +
    '</div><div class="tabs">' +
    [
      ["details", "Overview"],
      ["fixtures", "Fixtures & scores"],
      ["standings", e.format === "Knockout" ? "Bracket" : "Standings"],
    ]
      .map(
        ([k, n]) =>
          '<a href="' +
          eventUrl(e.id) +
          "/" +
          k +
          '" class="' +
          (k === tab ? "selected" : "") +
          '">' +
          n +
          "</a>",
      )
      .join("") +
    '</div><div class="panel">' +
    body +
    "</div>"
  );
}
export function workspace(d) {
  const u = d.user;
  if (!u)
    return "<h1>Workspace</h1>" + btn("Sign in", "login", "", "btn primary");
  const org = u.role === "organizer",
    rep = u.role === "representative",
    student = u.role === "student";
  const title = org
    ? "Organizer desk"
    : rep
      ? "Representative desk"
      : student
        ? "Student dashboard"
        : "Officials desk";
  let content = "";
  if (org || rep || student) {
    const rows = d.entries.filter((x) =>
      org ? x.status === "Pending" : x.owner === u.id,
    );
    content =
      '<section class="panel"><h2>' +
      (org ? "Eligibility review" : "My entries") +
      "</h2>" +
      (rows.length
        ? rows
            .map(
              (x) =>
                '<div class="workrow"><div><strong>' +
                h(x.name) +
                "</strong><small>" +
                h(d.events.find((e) => e.id === x.event).name) +
                " · " +
                h(x.id) +
                (x.reason ? " · " + h(x.reason) : "") +
                "</small></div>" +
                badge(x.status) +
                (org
                  ? btn("Review", "review", x.id, "btn small")
                  : ["Returned", "Pending"].includes(x.status) &&
                      d.events.find((e) => e.id === x.event)?.registration === "Open"
                    ? btn("Edit entry", "editEntry", x.id, "btn small")
                    : "") +
                "</div>",
            )
            .join("")
        : quiet(
            org
              ? "All entries have been reviewed."
              : "Your registration receipts will appear here.",
          )) +
      "</section>";
  }
  if (org)
    content +=
      '<section class="panel"><h2>Tournament scheduling</h2>' +
      d.events
        .map(
          (e) =>
            '<div class="workrow"><div><a href="' +
            eventUrl(e.id) +
            '"><strong>' +
            h(e.name) +
            "</strong></a><small>" +
            e.count +
            " approved · " +
            e.format +
            "</small></div>" +
            (d.matches.some((m) => m.event === e.id)
              ? '<a class="btn small" href="' +
                eventUrl(e.id) +
                '/fixtures">Manage fixtures</a>'
              : btn("Generate fixtures", "generate", e.id, "btn small")) +
            "</div>",
        )
        .join("") +
      "</section>";
  if (u.role === "official")
    content +=
      '<section class="panel"><h2>Assigned matches</h2>' +
      fixtureRows(
        d,
        d.matches.filter((x) => x.official === u.id),
        u,
      ) +
      "</section>";
  return (
    '<div class="pagehead"><div><div class="eyebrow">Role workspace</div><h1>' +
    title +
    "</h1><p>" +
    (student ? h(u.name) + " · " : "") +
    h(u.college) +
    "</p></div>" +
    (org
      ? btn(icon("plus") + "Publish tournament", "publish", "", "btn primary")
      : rep || student
        ? '<a class="btn primary" href="#tournaments">Find a tournament</a>'
        : "") +
    "</div>" +
    content +
    '<section class="panel"><div class="sectop"><h2>Schedule notifications</h2>' +
    btn("Preferences", "preference", "", "btn small") +
    "</div><p>" +
    h(u.email) +
    " · " +
    (u.verified ? "Verified" : "Verification required") +
    " · " +
    (u.optIn ? "Subscribed" : "Unsubscribed") +
    "</p>" +
    (!u.verified
      ? btn("Enter verification code", "verifyAddress", "", "btn small")
      : "") +
    (d.mail.length
      ? d.mail
          .map(
            (m) =>
              '<details class="mail"><summary>' +
              h(m.subject) +
              " " +
              badge(m.status) +
              "</summary><small>" +
              h(m.to) +
              " · " +
              h(m.via || m.error || "Queued") +
              " · Attempts " +
              m.attempts +
              (m.lastFailure ? " · Last failure: " + h(m.lastFailure) : "") +
              '</small><p class="rules">' +
              h(m.body) +
              "</p></details>",
          )
          .join("")
      : quiet("No schedule messages yet.")) +
    "</section>"
  );
}
