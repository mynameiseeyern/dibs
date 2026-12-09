import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ReceiptClaim, ReceiptItem } from "@dibs/shared/receipts";

/**
 * Receipts (ARV-33, migration 0038): a receipt photo, its items and who tapped what, before it
 * becomes a bill. Its own store, Supabase or in memory, so it doesn't touch lib/store. Callers
 * check who came (app/p/[slug]/bills/receipt-actions.ts).
 */

const BUCKET = "receipts";

export interface Receipt {
  id: string;
  plan_id: string;
  payer_member_id: string;
  title: string;
  photo_path: string | null;
  total_cents: number | null;
  payid: string | null;
  payid_name: string | null;
  /** What the plan's bills are in (migration 0042). Older rows: AUD. */
  currency: string;
  seed: string;
  read_ok: boolean;
  bill_id: string | null;
  created_at: string;
}

export interface FullReceipt extends Receipt {
  items: (ReceiptItem & { position: number })[];
  claims: ReceiptClaim[];
}

type NewReceipt = Pick<Receipt, "plan_id" | "payer_member_id" | "title" | "payid" | "payid_name"> & { currency?: string };
type Patch = Partial<Pick<Receipt, "title" | "total_cents" | "read_ok" | "bill_id" | "photo_path">>;

interface ReceiptStore {
  create(r: NewReceipt): Promise<Receipt>;
  forPlan(planId: string): Promise<FullReceipt[]>;
  get(planId: string, id: string): Promise<FullReceipt | null>;
  update(id: string, patch: Patch): Promise<void>;
  remove(id: string): Promise<void>;
  setItems(receiptId: string, items: { name: string; cents: number }[]): Promise<void>;
  addItem(receiptId: string, item: { name: string; cents: number }): Promise<void>;
  updateItem(receiptId: string, itemId: string, item: { name: string; cents: number }): Promise<void>;
  removeItem(receiptId: string, itemId: string): Promise<void>;
  /** Tap or untap an item. */
  toggleClaim(receiptId: string, itemId: string, memberId: string): Promise<void>;
  savePhoto(planId: string, receiptId: string, bytes: Uint8Array): Promise<string>;
  photo(path: string): Promise<Uint8Array | null>;
  /** Every receipt photo on a plan, before the plan's deleted. */
  removePhotos(planId: string): Promise<void>;
}

const now = () => new Date().toISOString();
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// ---------- Supabase ----------

let client: SupabaseClient | null = null;
function admin(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
const COLS = "id, plan_id, payer_member_id, title, photo_path, total_cents, payid, payid_name, currency, seed, read_ok, bill_id, created_at";
/** Items and taps don't carry plan_id: touching the receipt is what pings live pages. */
const touch = async (receiptId: string) => must(await admin().from("receipts").update({ updated_at: now() }).eq("id", receiptId));

async function fill(rows: Receipt[]): Promise<FullReceipt[]> {
  if (!rows.length) return [];
  const items = must(
    await admin()
      .from("receipt_items")
      .select("id, receipt_id, position, name, cents")
      .in("receipt_id", rows.map((r) => r.id))
      .order("position")
  ) as (ReceiptItem & { receipt_id: string; position: number })[];
  const claims = items.length ? (must(await admin().from("receipt_claims").select("item_id, member_id").in("item_id", items.map((i) => i.id))) as ReceiptClaim[]) : [];
  return rows.map((r) => {
    const mine = items.filter((i) => i.receipt_id === r.id).map(({ receipt_id: _, ...i }) => i);
    const ids = new Set(mine.map((i) => i.id));
    return { ...r, items: mine, claims: claims.filter((c) => ids.has(c.item_id)) };
  });
}

const supabaseReceipts: ReceiptStore = {
  async create(r) {
    return must(await admin().from("receipts").insert(r).select(COLS).single()) as Receipt;
  },
  async forPlan(planId) {
    return fill(must(await admin().from("receipts").select(COLS).eq("plan_id", planId).order("created_at")) as Receipt[]);
  },
  async get(planId, id) {
    if (!isUuid(id)) return null;
    const row = must(await admin().from("receipts").select(COLS).eq("plan_id", planId).eq("id", id).maybeSingle()) as Receipt | null;
    return row ? (await fill([row]))[0]! : null;
  },
  async update(id, patch) {
    must(await admin().from("receipts").update({ ...patch, updated_at: now() }).eq("id", id));
  },
  async remove(id) {
    const row = must(await admin().from("receipts").select("photo_path").eq("id", id).maybeSingle()) as { photo_path: string | null } | null;
    if (row?.photo_path) await admin().storage.from(BUCKET).remove([row.photo_path]);
    must(await admin().from("receipts").delete().eq("id", id));
  },
  async setItems(receiptId, items) {
    must(await admin().from("receipt_items").delete().eq("receipt_id", receiptId));
    if (items.length) must(await admin().from("receipt_items").insert(items.map((i, n) => ({ receipt_id: receiptId, position: n, name: i.name, cents: i.cents }))));
    await touch(receiptId);
  },
  async addItem(receiptId, item) {
    const last = must(await admin().from("receipt_items").select("position").eq("receipt_id", receiptId).order("position", { ascending: false }).limit(1)) as { position: number }[];
    must(await admin().from("receipt_items").insert({ receipt_id: receiptId, position: (last[0]?.position ?? -1) + 1, name: item.name, cents: item.cents }));
    await touch(receiptId);
  },
  async updateItem(receiptId, itemId, item) {
    must(await admin().from("receipt_items").update({ name: item.name, cents: item.cents }).eq("receipt_id", receiptId).eq("id", itemId));
    await touch(receiptId);
  },
  async removeItem(receiptId, itemId) {
    must(await admin().from("receipt_items").delete().eq("receipt_id", receiptId).eq("id", itemId));
    await touch(receiptId);
  },
  async toggleClaim(receiptId, itemId, memberId) {
    const item = must(await admin().from("receipt_items").select("id").eq("receipt_id", receiptId).eq("id", itemId).maybeSingle());
    if (!item) return;
    const had = must(await admin().from("receipt_claims").select("item_id").eq("item_id", itemId).eq("member_id", memberId).maybeSingle());
    if (had) must(await admin().from("receipt_claims").delete().eq("item_id", itemId).eq("member_id", memberId));
    else must(await admin().from("receipt_claims").insert({ item_id: itemId, member_id: memberId }));
    await touch(receiptId);
  },
  async savePhoto(planId, receiptId, bytes) {
    const path = `${planId}/${receiptId}.jpg`;
    const up = await admin().storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: true });
    if (up.error) throw new Error(up.error.message);
    return path;
  },
  async photo(path) {
    const { data, error } = await admin().storage.from(BUCKET).download(path);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  },
  async removePhotos(planId) {
    const rows = must(await admin().from("receipts").select("photo_path").eq("plan_id", planId).not("photo_path", "is", null)) as { photo_path: string }[];
    if (rows.length) await admin().storage.from(BUCKET).remove(rows.map((r) => r.photo_path));
  },
};

// ---------- In memory (local demo mode) ----------

interface MemDb {
  receipts: Map<string, Receipt>;
  items: Map<string, ReceiptItem & { receipt_id: string; position: number }>;
  claims: ReceiptClaim[];
  photos: Map<string, Uint8Array>;
}
const g = globalThis as unknown as { __dibsReceipts?: MemDb };
const mem: MemDb = (g.__dibsReceipts ??= { receipts: new Map(), items: new Map(), claims: [], photos: new Map() });
const memFill = (r: Receipt): FullReceipt => {
  const items = [...mem.items.values()]
    .filter((i) => i.receipt_id === r.id)
    .sort((a, b) => a.position - b.position)
    .map(({ receipt_id: _, ...i }) => i);
  const ids = new Set(items.map((i) => i.id));
  return { ...r, items, claims: mem.claims.filter((c) => ids.has(c.item_id)) };
};

const memoryReceipts: ReceiptStore = {
  async create(r) {
    const row: Receipt = { ...r, currency: r.currency ?? "AUD", id: crypto.randomUUID(), photo_path: null, total_cents: null, seed: crypto.randomUUID().slice(0, 16), read_ok: false, bill_id: null, created_at: now() };
    mem.receipts.set(row.id, row);
    return { ...row };
  },
  async forPlan(planId) {
    return [...mem.receipts.values()].filter((r) => r.plan_id === planId).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(memFill);
  },
  async get(planId, id) {
    const r = mem.receipts.get(id);
    return r && r.plan_id === planId ? memFill(r) : null;
  },
  async update(id, patch) {
    const r = mem.receipts.get(id);
    if (r) Object.assign(r, patch);
  },
  async remove(id) {
    const r = mem.receipts.get(id);
    if (r?.photo_path) mem.photos.delete(r.photo_path);
    mem.receipts.delete(id);
    for (const [k, i] of mem.items) if (i.receipt_id === id) mem.items.delete(k);
  },
  async setItems(receiptId, items) {
    for (const [k, i] of mem.items) if (i.receipt_id === receiptId) mem.items.delete(k);
    mem.claims = mem.claims.filter((c) => mem.items.has(c.item_id));
    items.forEach((i, n) => {
      const id = crypto.randomUUID();
      mem.items.set(id, { id, receipt_id: receiptId, position: n, name: i.name, cents: i.cents });
    });
  },
  async addItem(receiptId, item) {
    const id = crypto.randomUUID();
    const last = Math.max(-1, ...[...mem.items.values()].filter((i) => i.receipt_id === receiptId).map((i) => i.position));
    mem.items.set(id, { id, receipt_id: receiptId, position: last + 1, name: item.name, cents: item.cents });
  },
  async updateItem(receiptId, itemId, item) {
    const i = mem.items.get(itemId);
    if (i && i.receipt_id === receiptId) Object.assign(i, item);
  },
  async removeItem(receiptId, itemId) {
    const i = mem.items.get(itemId);
    if (i && i.receipt_id === receiptId) mem.items.delete(itemId);
    mem.claims = mem.claims.filter((c) => c.item_id !== itemId);
  },
  async toggleClaim(receiptId, itemId, memberId) {
    const i = mem.items.get(itemId);
    if (!i || i.receipt_id !== receiptId) return;
    const had = mem.claims.findIndex((c) => c.item_id === itemId && c.member_id === memberId);
    if (had >= 0) mem.claims.splice(had, 1);
    else mem.claims.push({ item_id: itemId, member_id: memberId });
  },
  async savePhoto(planId, receiptId, bytes) {
    const path = `${planId}/${receiptId}.jpg`;
    mem.photos.set(path, bytes);
    return path;
  },
  async photo(path) {
    return mem.photos.get(path) ?? null;
  },
  async removePhotos(planId) {
    for (const k of mem.photos.keys()) if (k.startsWith(`${planId}/`)) mem.photos.delete(k);
  },
};

export const receipts: ReceiptStore = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseReceipts : memoryReceipts;
