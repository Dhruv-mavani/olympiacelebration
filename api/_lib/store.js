// Photos and the "which photo goes where" list live in Vercel Blob, separate from the code,
// so deploying the website never touches the owner's photos.
import { put, list, del } from "@vercel/blob";

// Overwritten files can be served stale from the storage cache, so every save writes a new file
// (named by time) and readers pick the newest one.
const LISTS = "site/list-";
const SLOTS = ["walk-1", "walk-2", "walk-3", "walk-4", "walk-5", "tour-card"];
const ORIGINAL = /^images\/[a-z0-9-]+\.webp$/;
// Public address of this project's own store, taken from the access token.
const storeHost = () => `${(process.env.BLOB_READ_WRITE_TOKEN || "").split("_")[3]?.toLowerCase()}.public.blob.vercel-storage.com`;

function uploaded(src) {
  try {
    const url = new URL(src);
    return url.protocol === "https:" && url.hostname === storeHost() && url.pathname.startsWith("/photos/");
  } catch { return false; }
}

// Keeps only what the website understands, so a bad request cannot put anything else on the page.
export function clean(data) {
  const slots = {};
  for (const id of SLOTS) if (uploaded(data?.slots?.[id])) slots[id] = data.slots[id];
  let gallery = null;
  if (Array.isArray(data?.gallery)) {
    gallery = data.gallery.slice(0, 40)
      .filter(g => typeof g?.src === "string" && (ORIGINAL.test(g.src) || uploaded(g.src)))
      .map(g => {
        const item = { src: g.src };
        if (typeof g.title === "string" && g.title.trim()) item.title = g.title.trim().slice(0, 40);
        else if (/^g_[a-z]+$/.test(g.key || "")) item.key = g.key;
        return item;
      });
  }
  return { slots, gallery };
}

const versions = async () => (await list({ prefix: LISTS })).blobs.sort((a, b) => b.pathname.localeCompare(a.pathname));

async function load(version) {
  if (!version) return { slots: {}, gallery: null };
  const response = await fetch(version.url);
  if (!response.ok) throw new Error(`Photo list could not be read (${response.status})`);
  return clean(await response.json());
}

export const readList = async () => load((await versions())[0]);

const used = data => new Set([...Object.values(data.slots), ...(data.gallery || []).map(g => g.src)].filter(uploaded));

export async function writeList(data) {
  const saved = await versions();
  const before = await load(saved[0]), after = clean(data);
  await put(`${LISTS}${Date.now()}.json`, JSON.stringify(after), { access: "public", addRandomSuffix: false, contentType: "application/json" });
  // Tidy up: older lists, and photos that are no longer shown anywhere.
  const keep = used(after);
  const gone = [...saved.slice(1).map(v => v.url), ...[...used(before)].filter(src => !keep.has(src))];
  if (gone.length) await del(gone).catch(() => {});
  return after;
}

const TYPES = [
  { ext: "jpg", type: "image/jpeg", is: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "webp", type: "image/webp", is: b => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" }
];

export async function savePhoto(bytes) {
  const kind = TYPES.find(t => t.is(bytes));
  if (!kind) return null;
  const { url } = await put(`photos/photo.${kind.ext}`, bytes, { access: "public", addRandomSuffix: true, contentType: kind.type });
  return url;
}
