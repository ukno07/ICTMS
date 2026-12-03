export const html = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const shapes = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/>',
  cup: '<path d="M7 3h10v5c0 4-2 6-5 6s-5-2-5-6zM7 5H3v2c0 3 2 4 5 4m9-6h4v2c0 3-2 4-5 4m-4 3v5m-5 2h10m-8-2h6"/>',
  pulse: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  pin: '<path d="M12 21s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="9" r="2.4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  person:
    '<circle cx="12" cy="7" r="3.5"/><path d="M4 21v-2a8 7 0 0 1 16 0v2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  filter:
    '<path d="M3 7h18M3 17h18"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.5 4h-5L8 11zM12 8V3m4 8 5-1m-6 5 2 5m-8-5-2 5m1-9-5-1"/>',
  basket:
    '<circle cx="12" cy="12" r="9"/><path d="m6 5 13 13M5 18 18 5M3 10q7 1 10-7m-2 18q1-7 10-9"/>',
  shuttle:
    '<path d="m7 14 3 3 9-10-2-3-3 1-2-2-4 10zm0 0-2 2c-3 3 1 7 4 4l2-3m-1-5 5-7"/>',
  volley:
    '<circle cx="12" cy="12" r="9"/><path d="m12 12 1-9m-1 9 8 5m-8-5-8 4m4-12q-2 5 1 10m11-7q-5-1-8 1m-5 11q4-1 7-6"/>',
  building: '<path d="m2 9 10-6 10 6H2zm2 11h16M6 10v7m6-7v7m6-7v7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 6 9 7 9-7"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v9c-5 4-9-4-14 0"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  broadcast:
    '<circle cx="12" cy="12" r="1.5"/><path d="M7.5 7.5a6.3 6.3 0 0 0 0 9m9-9a6.3 6.3 0 0 1 0 9M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
};
export const icon = (name, size = 18) =>
  '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
  (shapes[name] || shapes.cup) +
  "</svg>";
export const sportCode = (s) =>
  ({
    Football: "ball",
    Basketball: "basket",
    Badminton: "shuttle",
    Volleyball: "volley",
  })[s] || "cup";
export const sportMark = (s) =>
  '<span class="sportmark ' +
  sportCode(s) +
  '">' +
  icon(sportCode(s), 25) +
  "</span>";
export const dateLabel = (v, opts = { day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("en-GB", {
    ...opts,
    timeZone: "Asia/Kolkata",
  }).format(new Date(v.length === 10 ? v + "T12:00:00+05:30" : v));
export const timeLabel = (v) =>
  dateLabel(v, { hour: "2-digit", minute: "2-digit", hour12: true });
export const dateRange = (e) => dateLabel(e.start) + " – " + dateLabel(e.end);
export const localInput = (v) =>
  new Date(Date.parse(v) + 19800000).toISOString().slice(0, 16);
export const badge = (s) =>
  '<span class="badge ' +
  ({
    Open: "green",
    Live: "live",
    Approved: "green",
    Final: "grey",
    Pending: "amber",
    Returned: "amber",
    Rejected: "red",
    Delivered: "green",
    Retrying: "red",
  }[s] || "grey") +
  '">' +
  (s === "Live" ? "<i></i>" : "") +
  html(s) +
  "</span>";
export const btn = (label, action, id = "", cls = "btn") =>
  '<button class="' +
  cls +
  '" data-action="' +
  action +
  '" data-id="' +
  html(id) +
  '">' +
  label +
  "</button>";
export const eventUrl = (id) => "#event/" + encodeURIComponent(id);
export const quiet = (msg) => '<div class="empty">' + html(msg) + "</div>";
export const crest = (name, idx) =>
  '<span class="crest c' +
  idx +
  '" aria-hidden="true"><svg viewBox="0 0 32 36"><path d="M2 3 16 1l14 2v15q-1 9-14 16Q3 28 2 18z" fill="currentColor"/><path d="M6 7 16 5l10 2v9q0 8-10 14Q6 24 6 16z" fill="none" stroke="white" opacity=".6"/><path d="m11 15 3 3 6-7-3 11h-6z" fill="white"/></svg></span>';
export const brand =
  '<span class="brandmark" aria-hidden="true"><i></i><i></i><i></i></span><span>Fieldline</span>';
