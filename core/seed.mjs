import { today, passwordHash } from "./common.mjs";
export async function initialState(
  password = "Fieldline2026!",
  now = Date.now(),
) {
  const day = (n) => today(now + n * 86400000);
  const users = [
    ["org", "organizer", "Tournament desk", "Techno Main Salt Lake"],
    [
      "rep",
      "representative",
      "College representative",
      "Techno Main Salt Lake",
    ],
    ["official", "official", "Match official", "Officials panel"],
    ["official2", "official", "Second official", "Officials panel"],
    ["student1", "student", "Demo Student 1", "Techno Main Salt Lake"],
    ["student2", "student", "Demo Student 2", "Jadavpur University"],
    ["student3", "student", "Demo Student 3", "Heritage Institute of Technology"],
  ].map(([id, role, name, college]) => ({
    id,
    role,
    name,
    college,
    login: id + "@fieldline.test",
    email: id + "@fieldline.test",
    verified: role !== "student",
    optIn: id === "rep",
  }));
  await Promise.all(
    users.map(async (u) => {
      u.salt = crypto.randomUUID();
      const initialPassword =
        u.role === "student" ? "FieldlineStudentDemo2026!" : password;
      u.hash = await passwordHash(initialPassword, u.salt);
    }),
  );
  const base = {
    format: "Knockout",
    kind: "Team",
    min: 5,
    max: 11,
    rules:
      "Current students must represent their own college and carry a valid student ID.",
    win: 3,
    draw: 1,
    loss: 0,
    tie: "difference",
    version: 1,
  };
  const events = [
    {
      id: "varsity-cup",
      name: "Varsity Football Cup",
      sport: "Football",
      host: "Techno Main Salt Lake",
      venue: "Salt Lake Sports Ground",
      start: day(12),
      end: day(15),
      deadline: day(8),
    },
    {
      id: "hoops-league",
      name: "Campus Hoops League",
      sport: "Basketball",
      host: "Jadavpur University",
      venue: "JU Indoor Arena",
      start: day(-1),
      end: day(3),
      deadline: day(-3),
      format: "Round robin",
      min: 5,
      max: 8,
    },
    {
      id: "shuttle-open",
      name: "Inter-College Badminton Open",
      sport: "Badminton",
      host: "Heritage Institute of Technology",
      venue: "Heritage Sports Hall",
      start: day(17),
      end: day(19),
      deadline: day(13),
      kind: "Individual",
      min: 1,
      max: 1,
    },
    {
      id: "volley-classic",
      name: "Eastside Volleyball Classic",
      sport: "Volleyball",
      host: "IEM Kolkata",
      venue: "IEM Sports Complex",
      start: day(22),
      end: day(24),
      deadline: day(18),
      min: 6,
      max: 9,
    },
  ].map((e) => ({ ...base, ...e }));
  const entries = [];
  function seedEntry(event, name, college, prefix, count) {
    const id = prefix + "-01";
    entries.push({
      id,
      event,
      name,
      college,
      owner: college === "Techno Main Salt Lake" ? "rep" : "seed",
      status: "Approved",
      version: 1,
      reason: "",
      roster: Array.from({ length: count }, (_, i) => ({
        name: name + " player " + (i + 1),
        studentId: prefix + "-" + (100 + i),
      })),
    });
    return id;
  }
  const clubs = [
    ["TMSL Tigers", "Techno Main Salt Lake", "TMSL"],
    ["JU Falcons", "Jadavpur University", "JUF"],
    ["Heritage Hawks", "Heritage Institute of Technology", "HIT"],
    ["IEM Eagles", "IEM Kolkata", "IEM"],
  ];
  clubs.forEach(([n, c, p]) => seedEntry("varsity-cup", n, c, "FB-" + p, 5));
  const b = clubs.map(([n, c, p]) =>
    seedEntry("hoops-league", n, c, "BB-" + p, 5),
  );
  const pairs = [
    [0, 1, 1, 0, "Live", 42, 38],
    [2, 3, 1, 0, "Final", 54, 48],
    [0, 2, 2, 1, "Scheduled", 0, 0],
    [1, 3, 2, 1, "Scheduled", 0, 0],
    [0, 3, 3, 2, "Scheduled", 0, 0],
    [1, 2, 3, 2, "Scheduled", 0, 0],
  ];
  const matches = pairs.map(([a, c, round, days, status, sa, sb], i) => ({
    id: "BB-M" + (i + 1),
    event: "hoops-league",
    round,
    ordinal: i + 1,
    a: b[a],
    b: b[c],
    fromA: null,
    fromB: null,
    official: i % 2 ? "official2" : "official",
    venue: i % 2 ? "JU Court B" : "JU Indoor Arena",
    time: new Date(day(days) + "T15:00:00+05:30").toISOString(),
    minutes: 60,
    status,
    sa,
    sb,
    version: 1,
  }));
  return { users, events, entries, matches, audit: [], mail: [], sessions: [] };
}
