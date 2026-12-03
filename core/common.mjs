export class Problem extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}
export function requireThat(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}
export function str(value, label, max = 140) {
  requireThat(
    typeof value === "string" && value.trim() && value.trim().length <= max,
    "Enter a valid " + label + " (up to " + max + " characters).",
  );
  return value.trim();
}
export function num(value, label, min = 0, max = 9999) {
  requireThat(
    Number.isSafeInteger(value) && value >= min && value <= max,
    label + " must be a whole number from " + min + " to " + max + ".",
  );
  return value;
}
export const id = (prefix) =>
  prefix + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
export const normal = (value) =>
  String(value).trim().toLowerCase().replace(/\s+/g, " ");
export const today = (at = Date.now()) =>
  new Date(at + 19800000).toISOString().slice(0, 10);
export function date(value) {
  requireThat(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !isNaN(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value),
    "Enter a valid date.",
  );
  return value;
}
export const prettyTime = (iso) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso)) + " IST";
export function registration(s, e, at = Date.now()) {
  return today(at) <= e.deadline && !s.matches.some((m) => m.event === e.id)
    ? "Open"
    : "Closed";
}
export const entryName = (s, id) =>
  s.entries.find((x) => x.id === id)?.name || "To be decided";
export function find(list, key, type) {
  const x = list.find((row) => row.id === key);
  requireThat(x, type + " was not found.", 404);
  return x;
}
export function role(user, wanted) {
  requireThat(
    user?.role === wanted,
    "Your account does not have permission for this action.",
    403,
  );
}
export function version(row, expected) {
  requireThat(
    row.version === expected,
    "This record changed since you opened it. Close this form, refresh and review the latest version.",
    409,
  );
}
export function email(value) {
  let e = normal(str(value, "email address", 200));
  requireThat(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
    "Enter a valid email address.",
  );
  return e;
}
export const sha = async (text) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
export const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
export async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: 100000,
        salt: new TextEncoder().encode(salt),
      },
      key,
      256,
    ),
  );
}
