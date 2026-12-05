import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { currentVersion, STALE_MESSAGE } from "@/lib/versioned";
import { saveCollections } from "@/app/admin/(app)/storefront/collections/actions";
import type { Collection } from "@/config/collections";
import { h, ID, resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
const lineup = (o: Partial<Collection> = {}): Collection => ({ id: "lineup", handle: "the-lineup", title: "THE LINEUP", line: "One line.", seoTitle: "", seoDescription: "", items: [], ...o });
const form = (collections: unknown[], version = currentVersion("pages_content", "collections")) => {
  const fd = new FormData();
  fd.set("payload", JSON.stringify({ collections }));
  fd.set("version", String(version));
  return fd;
};
const saved = () => (JSON.parse((sql().prepare("SELECT value FROM pages_content WHERE key = 'collections'").get() as { value: string }).value) as { collections: Collection[] }).collections;

beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM pages_content").run();
  h.user = { id: ID.owner, email: "owner@t.test" };
});

describe("collections: save", () => {
  it("saves title, handle, order and hidden products, adds a second collection, and audits each save", async () => {
    const items = [{ productId: "a", visible: true }, { productId: "b", visible: false }];
    expect(((await saveCollections(null, form([lineup({ items })]))) as { ok?: string }).ok).toBeTruthy();
    expect(saved()[0].items).toEqual(items);
    await saveCollections(null, form([lineup({ title: "THE FULL LINEUP", handle: "all-honey" })]));
    expect(saved()[0]).toMatchObject({ title: "THE FULL LINEUP", handle: "all-honey" });
    await saveCollections(null, form([lineup(), { id: "gifts", handle: "gifts", title: "GIFTS", line: "", seoTitle: "", seoDescription: "", items: [] }]));
    expect(saved().map((c) => c.handle)).toEqual(["the-lineup", "gifts"]);
    expect((sql().prepare("SELECT COUNT(*) c FROM audit_log WHERE action = 'collections_update'").get() as { c: number }).c).toBe(3);
  });

  it("refuses a bad handle, a duplicate handle, forbidden wording, a missing title and removing the Lineup", async () => {
    const err = async (list: unknown[]) => ((await saveCollections(null, form(list))) as { error?: string }).error ?? "";
    expect(await err([lineup({ handle: "Bad Handle!" })])).toMatch(/handle/);
    expect(await err([lineup(), { ...lineup(), id: "x" }])).toMatch(/already uses/);
    expect(await err([lineup({ title: "LIMITED OFFER" })])).toMatch(/not allowed/);
    expect(await err([lineup({ title: "" })])).toMatch(/title/);
    expect(await err([{ ...lineup(), id: "other", handle: "other" }])).toMatch(/cannot be removed/);
    expect(sql().prepare("SELECT COUNT(*) c FROM pages_content WHERE key = 'collections'").get()).toEqual({ c: 0 });
  });

  it("a stale save is refused and changes nothing", async () => {
    await saveCollections(null, form([lineup({ title: "FIRST" })], 0));
    const r = (await saveCollections(null, form([lineup({ title: "SECOND" })], 0))) as { error?: string };
    expect(r.error).toBe(STALE_MESSAGE);
    expect(saved()[0].title).toBe("FIRST");
  });

  it("staff cannot save (403)", async () => {
    h.user = { id: ID.staff, email: "staff@t.test" };
    await expect(saveCollections(null, form([lineup()]))).rejects.toThrow("HTTP_403");
  });
});
