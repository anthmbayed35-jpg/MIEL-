import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { deleteUpload, FILE_RE, parseUpload, saveProductImage } from "@/lib/storage";
import { GET as serve } from "@/app/uploads/[file]/route";
import { h, ID, resetState, testDir } from "../support/state";
import { seedStore } from "../support/seed";

sharp.cache(false); // Windows keeps files open while sharp caches them
let S: Awaited<ReturnType<typeof seedStore>>;
beforeEach(async () => {
  resetState();
  S = await seedStore();
});
const uploads = () => path.join(testDir(), "uploads");

const img = async (w: number, h: number, fmt: "jpeg" | "png" | "webp" = "jpeg", exif = false) => {
  let s = sharp({ create: { width: w, height: h, channels: 3, background: "#DAFC69" } });
  if (exif) s = s.withExif({ IFD0: { Copyright: "SECRET-OWNER-NAME", Software: "gps-phone" } });
  const buf = await s[fmt]().toBuffer();
  return new File([new Uint8Array(buf)], `photo.${fmt}`, { type: `image/${fmt}` });
};
const get = (file: string) => serve(new Request(`https://miel.example/uploads/${file}`), { params: Promise.resolve({ file }) });

describe("image upload: validation and re-encoding", () => {
  it("a JPEG becomes AVIF + WebP at responsive widths, never upscaled", async () => {
    const src = await saveProductImage(await img(1200, 1500));
    const u = parseUpload(src)!;
    expect(u).toMatchObject({ widths: [480, 768, 1080], width: 1200, height: 1500 }); // 1600 would upscale: not made
    for (const w of u.widths) for (const ext of ["avif", "webp"]) expect(fs.existsSync(path.join(uploads(), `${u.id}-${w}.${ext}`)), `${w}.${ext}`).toBe(true);
    expect(fs.existsSync(path.join(uploads(), `${u.id}-1600.webp`))).toBe(false);
    const meta = await sharp(path.join(uploads(), `${u.id}-768.webp`)).metadata();
    expect(meta.width).toBe(768);
    expect(meta.height).toBe(960);
  });

  it("a large image gets all four sizes", async () => {
    expect(parseUpload(await saveProductImage(await img(2400, 3000)))!.widths).toEqual([480, 768, 1080, 1600]);
  });

  it("strips EXIF and every other metadata (no GPS, no names) from every output file", async () => {
    const src = await saveProductImage(await img(1200, 1500, "jpeg", true));
    const u = parseUpload(src)!;
    for (const f of fs.readdirSync(uploads()).filter((x) => x.startsWith(u.id))) {
      const bytes = fs.readFileSync(path.join(uploads(), f));
      expect(bytes.includes(Buffer.from("SECRET-OWNER-NAME")), f).toBe(false);
      const m = await sharp(bytes).metadata();
      expect(m.exif, f).toBeUndefined();
    }
  });

  it("accepts PNG and WebP, refuses everything else (GIF, SVG, text, HTML, a PNG that is really a script)", async () => {
    await saveProductImage(await img(800, 800, "png"));
    await saveProductImage(await img(800, 800, "webp"));
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><script>alert(1)</script></svg>'], "x.svg", { type: "image/svg+xml" });
    const gif = new File([new Uint8Array(await sharp({ create: { width: 800, height: 800, channels: 3, background: "#fff" } }).gif().toBuffer())], "x.gif", { type: "image/gif" });
    const html = new File(["<html><script>alert(1)</script></html>"], "x.png", { type: "image/png" });
    const text = new File(["hello"], "x.jpg", { type: "image/jpeg" });
    for (const f of [svg, gif, html, text]) await expect(saveProductImage(f), f.name).rejects.toThrow(/valid image|Only JPG/);
    expect(fs.readdirSync(uploads()).every((n) => FILE_RE.test(n))).toBe(true); // nothing odd was written
  });

  it("enforces size and dimensions", async () => {
    await expect(saveProductImage(await img(400, 400))).rejects.toThrow(/too small/);
    await expect(saveProductImage(await img(8100, 700))).rejects.toThrow(/too large/);
    await expect(saveProductImage(new File([new Uint8Array(9 * 1024 * 1024)], "big.jpg"))).rejects.toThrow(/over 8 MB/);
    await expect(saveProductImage(new File([], "empty.jpg"))).rejects.toThrow(/Choose an image/);
  });

  it("an EXIF-rotated photo is measured after rotation", async () => {
    const portrait = await sharp({ create: { width: 1500, height: 1000, channels: 3, background: "#123456" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const u = parseUpload(await saveProductImage(new File([new Uint8Array(portrait)], "p.jpg")))!;
    expect([u.width, u.height]).toEqual([1000, 1500]);
  });

  it("deleting an upload removes every file and ignores built-in photo paths", async () => {
    const src = await saveProductImage(await img(1200, 1500));
    expect(fs.readdirSync(uploads()).length).toBeGreaterThan(0);
    deleteUpload("/images/red-burn/pouch-hero"); // a built-in photo: untouched, no error
    deleteUpload(src);
    expect(fs.readdirSync(uploads())).toEqual([]);
  });
});

describe("serving uploads: GET /uploads/<file>", () => {
  it("serves exactly the files the app made, with long-lived immutable caching and the right type", async () => {
    const u = parseUpload(await saveProductImage(await img(1200, 1500)))!;
    const webp = await get(`${u.id}-480.webp`);
    expect(webp.status).toBe(200);
    expect(webp.headers.get("content-type")).toBe("image/webp");
    expect(webp.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(webp.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await get(`${u.id}-480.avif`)).headers.get("content-type")).toBe("image/avif");
    expect((await get(`${u.id}-1600.webp`)).status).toBe(404); // not generated for this image
  });

  it("path traversal, listing, other file types and odd names are all 404", async () => {
    fs.writeFileSync(path.join(testDir(), "secret.txt"), "top secret");
    const evil = [
      "../miel.db", "..%2fmiel.db", "..\\miel.db", "%2e%2e/miel.db", "../../secret.txt", "secret.txt", "miel.db", "miel.db-wal", "",
      ".", "..", "/etc/passwd", "C:\\Windows\\win.ini", "11111111-1111-4111-8111-111111111111-480.png", "11111111-1111-4111-8111-111111111111-480.webp/../../miel.db",
      "11111111-1111-4111-8111-111111111111-999.webp", "x".repeat(5000), "11111111-1111-4111-8111-111111111111-480.webp\0.png",
    ];
    for (const f of evil) expect((await get(f)).status, JSON.stringify(f)).toBe(404);
    expect(fs.readFileSync(path.join(testDir(), "secret.txt"), "utf8")).toBe("top secret");
  });
});

const rows = () => getEngine().sqlite.prepare("SELECT id, src, alt, kind, sort, focal_x, focal_y FROM product_images WHERE product_id = ? ORDER BY sort").all(S.red.id) as { id: string; src: string; alt: string; kind: string; sort: number; focal_x: number; focal_y: number }[];
const save = async (items: unknown[], sig?: string) => {
  const { saveProductImages } = await import("@/app/admin/(app)/products/actions");
  const { imagesSig } = await import("@/lib/product-images");
  const f = new FormData();
  f.set("product_id", S.red.id);
  f.set("sig", sig ?? imagesSig(S.red.id));
  f.set("payload", JSON.stringify(items));
  return saveProductImages(null, f);
};
const item = (src: string, alt = "RED BURN carton, 12 sachets", extra: Record<string, unknown> = {}) => ({ src, alt, label: "", kind: "extra", focalX: 50, focalY: 50, ...extra });
const upload = async (w = 1200, hh = 1500) => saveProductImage(await img(w, hh));

describe("the upload route", () => {
  const post = async (file: File, origin?: string) => {
    const { POST } = await import("@/app/admin/api/product-image/route");
    const fd = new FormData();
    fd.set("file", file);
    return POST(new Request("https://miel.example/admin/api/product-image", { method: "POST", body: fd, headers: { host: "miel.example", ...(origin ? { origin } : {}) } }));
  };
  it("not signed in: 401. Staff: 403. Manager and owner: the picture is stored and described", async () => {
    h.user = null;
    expect((await post(await img(1200, 1500))).status).toBe(401);
    h.user = { id: ID.staff, email: "staff@t.test" };
    expect((await post(await img(1200, 1500))).status).toBe(403);
    for (const u of [{ id: ID.manager, email: "manager@t.test" }, { id: ID.owner, email: "owner@t.test" }]) {
      h.user = u;
      const r = await post(await img(1200, 1500, "png"));
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ src: expect.stringMatching(/^\/uploads\/[0-9a-f-]{36}@480-768-1080@1200x1500$/), width: 1200, height: 1500, bytes: expect.any(Number) });
    }
  });
  it("a bad file, a wrong origin and a missing file are refused with a clear message and leave nothing behind", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const bad = await post(new File(["not an image"], "x.jpg"));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/valid image/);
    expect((await post(await img(1200, 1500), "https://evil.example")).status).toBe(403);
    expect((await post(await img(300, 300))).status).toBe(400); // too small
    expect(fs.existsSync(uploads()) ? fs.readdirSync(uploads()) : []).toEqual([]);
  });
  it("keeps transparency (a PNG cut-out stays transparent in the WebP the site serves)", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const png = await sharp({ create: { width: 1000, height: 1200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const r = await post(new File([new Uint8Array(png)], "cut.png", { type: "image/png" }));
    const j = await r.json();
    expect(j.hasAlpha).toBe(true);
    const u = parseUpload(j.src)!;
    expect((await sharp(path.join(uploads(), `${u.id}-768.webp`)).metadata()).hasAlpha).toBe(true);
  });
});

describe("saving a product's photos", () => {
  it("not signed in: 401. Staff: 403. Manager and owner can save", async () => {
    const src = await upload();
    h.user = null;
    await expect(save([item(src)])).rejects.toThrow("HTTP_401");
    h.user = { id: ID.staff, email: "staff@t.test" };
    await expect(save([item(src)])).rejects.toThrow("HTTP_403");
    h.user = { id: ID.manager, email: "manager@t.test" };
    expect(await save([item(src)])).toMatchObject({ ok: expect.stringMatching(/1 added/) });
    h.user = { id: ID.owner, email: "owner@t.test" };
    expect(rows()).toHaveLength(1);
  });

  it("adds, reorders, swaps, sets the primary, edits alt text and the focal point, and every save is audited", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const [a, b, c] = [await upload(), await upload(), await upload()];
    await save([item(a, "first photo"), item(b, "second photo"), item(c, "third photo")]);
    let r = rows();
    expect(r.map((x) => x.alt)).toEqual(["first photo", "second photo", "third photo"]);
    // set the third as primary, swap the other two, give the middle one a focal point and a new role
    await save([{ ...item(c, "third photo"), id: r[2].id }, { ...item(b, "second photo"), id: r[1].id, focalX: 20, focalY: 80, kind: "sachets" }, { ...item(a, "first, edited"), id: r[0].id }]);
    r = rows();
    expect(r.map((x) => x.alt)).toEqual(["third photo", "second photo", "first, edited"]);
    expect(r.map((x) => x.sort)).toEqual([0, 1, 2]);
    expect(r[1]).toMatchObject({ kind: "sachets", focal_x: 20, focal_y: 80 });
    expect((getEngine().sqlite.prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'product_images_save'").get() as { n: number }).n).toBe(2);
  });

  it("replace in place keeps the position and the alt text; the old file is removed from the volume once nothing uses it", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const [a, b] = [await upload(), await upload()];
    await save([item(a, "kept alt"), item(b, "other")]);
    const r = rows();
    const fresh = await upload(1300, 1600);
    expect(await save([{ ...item(fresh, "kept alt"), id: r[0].id }, { ...item(b, "other"), id: r[1].id }])).toMatchObject({ ok: expect.stringMatching(/1 edited/) });
    expect(rows().map((x) => [x.src, x.alt])).toEqual([[fresh, "kept alt"], [b, "other"]]);
    expect(fs.existsSync(path.join(uploads(), `${parseUpload(a)!.id}-480.webp`))).toBe(false);
    expect(fs.existsSync(path.join(uploads(), `${parseUpload(fresh)!.id}-480.webp`))).toBe(true);
  });

  it("deleting a photo removes its row and its files, but a file another record still uses is kept", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const [a, b] = [await upload(), await upload()];
    await save([item(a), item(b)]);
    const r = rows();
    getEngine().sqlite.prepare("INSERT INTO pages_content (key, value, version) VALUES ('hero_slides', ?, 1)").run(JSON.stringify({ slides: [{ id: "x", bg: b }] })); // the slideshow uses b
    await save([{ ...item(a), id: r[0].id }]);
    expect(rows()).toHaveLength(1);
    expect(fs.existsSync(path.join(uploads(), `${parseUpload(b)!.id}-480.webp`))).toBe(true);
    // removing the last photo empties the list and removes its files; b is still the slideshow's, so it stays
    await save([]);
    expect(rows()).toHaveLength(0);
    expect(fs.existsSync(path.join(uploads(), `${parseUpload(a)!.id}-480.webp`))).toBe(false);
    expect(fs.existsSync(path.join(uploads(), `${parseUpload(b)!.id}-480.webp`))).toBe(true);
  });

  it("a save from an out-of-date page is refused and changes nothing", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const a = await upload();
    const { imagesSig } = await import("@/lib/product-images");
    const old = imagesSig(S.red.id);
    await save([item(a, "first")]);
    const r = await save([item(a, "second")], old);
    expect(r).toEqual({ error: expect.stringMatching(/changed elsewhere/) });
    expect(rows().map((x) => x.alt)).toEqual(["first"]);
  });

  it("refuses missing alt text, a picture that does not exist, a foreign id, a wrong role, too many photos and an outside address", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const a = await upload();
    const err = async (items: unknown[]) => ((await save(items)) as { error?: string }).error ?? "";
    expect(await err([item(a, "")])).toMatch(/alt text/);
    expect(await err([item("/uploads/11111111-1111-4111-8111-111111111111@480-768-1080@1200x1500")])).toMatch(/missing/);
    expect(await err([{ ...item(a), id: "not-mine" }])).toMatch(/does not belong/);
    expect(await err([item(a, "ok text", { kind: "banner" })])).toMatch(/role/);
    expect(await err(Array.from({ length: 13 }, () => item(a)))).toMatch(/At most 12/);
    expect(await err([item("https://evil.example/x.webp")])).toMatch(/from this site/);
    expect(rows()).toHaveLength(0);
  });
});
