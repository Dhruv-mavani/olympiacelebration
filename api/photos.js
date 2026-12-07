// Public: which photos the website should show.
import { readList } from "./_lib/store.js";

export async function GET() {
  try {
    return Response.json(await readList(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=120, stale-while-revalidate=60" } });
  } catch (error) {
    console.error(error);
    return Response.json({ slots: {}, gallery: null }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
