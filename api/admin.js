// Owner only: sign in, upload a photo, save the list.
import * as auth from "./_lib/auth.js";
import { readList, writeList, savePhoto } from "./_lib/store.js";

const MAX_BYTES = 4 * 1024 * 1024;
const reply = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function GET(request) {
  if (!auth.configured()) return reply({ error: "setup" }, 503);
  if (!auth.signedIn(request)) return reply({ error: "signin" }, 401);
  try { return reply(await readList()); }
  catch (error) { console.error(error); return reply({ error: "storage" }, 503); }
}

export async function POST(request) {
  // A custom header cannot be sent by another website without permission, which blocks forged requests.
  if (request.headers.get("x-admin") !== "1") return reply({ error: "forbidden" }, 403);
  if (!auth.configured()) return reply({ error: "setup" }, 503);
  const action = new URL(request.url, "http://localhost").searchParams.get("action");

  try {
    if (action === "login") {
      const who = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for") || "unknown";
      if (auth.locked(who)) return reply({ error: "locked" }, 429);
      const { password } = await request.json().catch(() => ({}));
      if (!auth.checkPassword(password)) {
        auth.failed(who);
        await new Promise(done => setTimeout(done, 800));
        return reply({ error: "password" }, 401);
      }
      auth.succeeded(who);
      return reply({ ok: true }, 200, { "Set-Cookie": auth.sessionCookie() });
    }
    if (action === "logout") return reply({ ok: true }, 200, { "Set-Cookie": auth.clearCookie() });

    if (!auth.signedIn(request)) return reply({ error: "signin" }, 401);
    if (action === "upload") {
      const bytes = Buffer.from(await request.arrayBuffer());
      if (bytes.length > MAX_BYTES) return reply({ error: "size" }, 413);
      const url = await savePhoto(bytes);
      return url ? reply({ url }) : reply({ error: "type" }, 415);
    }
    if (action === "save") return reply(await writeList(await request.json()));
    return reply({ error: "unknown" }, 400);
  } catch (error) {
    console.error(error);
    return reply({ error: "storage" }, 500);
  }
}
