// One owner, one password (the ADMIN_PASSWORD environment variable). The session is a signed cookie,
// so nothing is stored on the server and changing the password signs everyone out.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "olympia_admin";
const WEEK = 7 * 24 * 60 * 60;
const password = () => process.env.ADMIN_PASSWORD || "";
export const configured = () => password().length >= 8;

const same = (a, b) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
const sign = expiry => createHmac("sha256", `${password()}|${process.env.BLOB_READ_WRITE_TOKEN || ""}`).update(String(expiry)).digest("base64url");
const cookie = (value, age) => `${COOKIE}=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

export const checkPassword = given => configured() && typeof given === "string" && same(given, password());
export function sessionCookie() {
  const expiry = Math.floor(Date.now() / 1000) + WEEK;
  return cookie(`${expiry}.${sign(expiry)}`, WEEK);
}
export const clearCookie = () => cookie("", 0);
export function signedIn(request) {
  if (!configured()) return false;
  const match = (request.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([\\w-]+)`));
  return !!match && +match[1] > Date.now() / 1000 && same(match[2], sign(match[1]));
}

// Slows down password guessing: 5 wrong tries lock that address for 15 minutes.
// Kept in memory, so it is per server instance rather than a hard global limit.
const tries = new Map();
const LOCK = 15 * 60 * 1000;
export function locked(who) {
  const entry = tries.get(who);
  if (entry && Date.now() - entry.at > LOCK) tries.delete(who);
  return (tries.get(who)?.count || 0) >= 5;
}
export const failed = who => tries.set(who, { count: (tries.get(who)?.count || 0) + 1, at: Date.now() });
export const succeeded = who => tries.delete(who);
