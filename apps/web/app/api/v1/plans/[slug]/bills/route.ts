import type { BillsAction } from "@dibs/shared/bills-api";
import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp } from "@/lib/api-plan";
import { billsDetail } from "@/lib/bills-view";
import { addBill, confirmPaid, saysPaid, settleNet, spin, toggleSpin, wrapUp } from "@/app/p/[slug]/bills/actions";
import { addItem, discardReceipt, editItem, removeItem, setTotal, splitReceipt, tapItem } from "@/app/p/[slug]/bills/receipt-actions";

export const dynamic = "force-dynamic";

/** The web's actions end with redirect() for the page; here the app just wants the result. */
const isRedirect = (e: unknown) => e instanceof Error && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT");
async function quietly<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    if (isRedirect(e)) return undefined;
    throw e;
  }
}
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 100) : []);
function form(fields: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}

/** `GET`: the bills screen (and wrap-up, for hosts), the web's bills page for the app. → `BillsDetail`. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return forApp(req, async () => {
    const detail = await billsDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}

/**
 * `POST` a `BillsAction`, through the web's own actions and their rules (bills/actions.ts and
 * bills/receipt-actions.ts). → `BillsDetail`, or `{ error }`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await readBody(req)) as Partial<BillsAction> & Record<string, unknown>;
  return forApp(req, async () => {
    let error: string | undefined;
    const r = str(body.receipt_id, 64);
    const item = str(body.item_id, 64);
    switch (body.action) {
      case "wrap":
        await quietly(() => wrapUp(slug, form({ came: ids(body.came), walkin: ids(body.walk_ins), next: body.next === "none" ? "none" : "bills" })));
        break;
      case "add": {
        const mode = str(body.mode, 10);
        const parts = (body.parts && typeof body.parts === "object" ? body.parts : {}) as Record<string, unknown>;
        const fields: Record<string, string | string[]> = { title: str(body.title, 80), total: str(body.total, 20), mode, on: ids(body.on), payid: str(body.payid, 120), pay_method: str(body.pay_method, 20), currency: str(body.currency, 3) };
        for (const [id, v] of Object.entries(parts)) fields[`${mode}:${id}`] = str(v, 20);
        error = (await quietly(() => addBill(slug, undefined, form(fields))))?.error;
        break;
      }
      case "says_paid":
        await saysPaid(slug, str(body.bill_id, 64));
        break;
      case "confirm":
        await confirmPaid(slug, str(body.bill_id, 64), str(body.member_id, 64));
        break;
      case "settle_net":
        await settleNet(slug, str(body.with, 64));
        break;
      case "toggle_spin":
        await toggleSpin(slug, str(body.bill_id, 64));
        break;
      case "spin":
        await quietly(() => spin(slug, str(body.bill_id, 64)));
        break;
      case "receipt_tap":
        error = (await tapItem(slug, r, item)).error;
        break;
      case "receipt_add":
        error = (await addItem(slug, r, form({ name: str(body.name, 60), price: str(body.price, 20) }))).error;
        break;
      case "receipt_edit":
        error = (await editItem(slug, r, item, form({ name: str(body.name, 60), price: str(body.price, 20) }))).error;
        break;
      case "receipt_remove":
        error = (await removeItem(slug, r, item)).error;
        break;
      case "receipt_total":
        error = (await setTotal(slug, r, form({ total: str(body.total, 20) }))).error;
        break;
      case "receipt_split":
        error = (await splitReceipt(slug, r)).error;
        break;
      case "receipt_discard":
        error = (await discardReceipt(slug, r)).error;
        break;
      default:
        return apiError("That's not something this can do.", 400);
    }
    if (error) return apiError(error, 400);
    const detail = await billsDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}
