import "server-only";
import type { BillsDetail, PayTo } from "@dibs/shared/bills-api";
import { formatAud, netDebts, rouletteTally } from "@dibs/shared/bills";
import { spinAllowed } from "@dibs/shared/plan-types";
import { DEFAULT_CURRENCY, isCurrency, planCurrency, type Currency } from "@dibs/shared/currencies";
import { planType } from "./plan-types";
import { extraOn, withPlusOne, wrapState } from "@dibs/shared/plans";
import type { Bill } from "@dibs/shared/types";
import { allSquare, oweReminder, owedToYou, tellPayer, youOwe } from "./copy";
import { OWE_REMIND_AFTER_MS, OWE_REMIND_AGAIN_MS, TELL_PAYER_AFTER_MS } from "./nudges";
import { payTo } from "./pay";
import { savedPay } from "./pay-save";
import { receipts as receiptStore } from "./receipts";
import { store } from "./store";
import { formatWhen } from "./time";
import { loadPlan } from "./viewer";

/**
 * The bills screen for the app (`GET /api/v1/plans/:slug/bills`): the web's bills and wrap-up pages
 * (app/p/[slug]/bills/page.tsx, app/p/[slug]/wrap/page.tsx) worked out on the server, with the same
 * rules. Bills and PayIDs only for people who came; you see your own share; the payer sees their
 * bill; everyone else sees "4 of 6 settled". Null if the plan doesn't exist for this person.
 */
export async function billsDetail(slug: string): Promise<BillsDetail | null> {
  const view = await loadPlan(slug);
  if (!view) return null;
  const { plan, members, me, isHost } = view;
  const billsOn = extraOn(plan, "bills");
  const byId = new Map(members.map((m) => [m.id, m]));
  const person = (id: string) => {
    const m = byId.get(id);
    return { id, name: m?.display_name ?? "Someone", colour: m?.colour ?? ("violet" as const) };
  };
  const first = (id: string | null) => (id ? byId.get(id)?.display_name.split(" ")[0] ?? "Someone" : "Someone");
  const profile = me?.user_id ? await store.getProfile(me.user_id) : null;

  // Wrap-up, for hosts (the web's /wrap): the default ticks are whoever said they were in.
  const ws = wrapState(plan);
  const wrap: BillsDetail["wrap"] =
    isHost && (plan.status === "wrapped" || ws !== "no")
      ? {
          state: plan.status === "wrapped" ? "done" : ws === "early" ? "early" : "ready",
          starts_label: ws === "early" ? formatWhen(plan.starts_at) : null,
          people: members
            .filter((m) => m.rsvp !== "out" || m.attended)
            .map((m) => ({
              id: m.id,
              name: withPlusOne(m.display_name, m),
              colour: m.colour,
              note: `${m.role === "organiser" ? "Organiser · " : ""}${!m.user_id && !m.guest_id ? "Came last minute" : m.rsvp === "in" ? "Said they were in" : m.rsvp === "maybe" ? "Said maybe" : "Didn't reply"}`,
              ticked: plan.status === "wrapped" ? m.attended === true : m.rsvp === "in" && !m.waitlisted,
              walk_in: !m.user_id && !m.guest_id,
            })),
        }
      : null;

  const base: BillsDetail = {
    plan: { slug: plan.slug, title: plan.title, status: plan.status, bills_on: billsOn },
    me: me
      ? { id: me.id, host: isHost, organiser: me.role === "organiser", attended: Boolean(me.attended), needs_payid: !profile?.payid, pay: savedPay(profile) }
      : null,
    wrap,
    came: [],
    settled: { done: 0, of: 0 },
    all_square: null,
    payer_note: null,
    owe: [],
    net: [],
    paid: [],
    spins: [],
    spun: [],
    tally: [],
    receipts: [],
  };
  // Bills and PayIDs are only for people confirmed at wrap-up.
  if (!me?.attended || plan.status !== "wrapped" || !billsOn) return base;

  const [bills, shares, allReceipts] = await Promise.all([store.listBills(plan.id), store.listShares(plan.id), receiptStore.forPlan(plan.id).catch(() => [])]);
  // One currency per plan (the first bill picks it). Before any bill: AUD, or what a receipt was started in.
  const currency = planCurrency(bills) ?? (allReceipts.find((r) => isCurrency(r.currency))?.currency as Currency | undefined) ?? DEFAULT_CURRENCY;
  const money = (cents: number) => formatAud(cents, currency);
  const receiptOf = new Map(allReceipts.filter((r) => r.bill_id && r.photo_path).map((r) => [r.bill_id!, `/api/v1/plans/${slug}/bills/receipt/${r.id}/photo`]));
  const payerOf = new Map(bills.map((b) => [b.id, b.payer_member_id]));
  const owedShares = shares.filter((s) => s.amount_cents > 0 && s.member_id !== payerOf.get(s.bill_id));
  const settled = owedShares.filter((s) => s.status === "confirmed").length;

  const payidFor = async (bill: Bill): Promise<PayTo | null> => {
    if (bill.payid) return payTo(bill.payid_name ?? first(bill.payer_member_id), bill.payid);
    const payer = byId.get(bill.payer_member_id);
    const p = payer?.user_id ? await store.getProfile(payer.user_id) : null;
    return p?.payid ? payTo(`${p.first_name} ${p.last_name}`.trim(), p.payid) : null;
  };
  const billOf = (id: string) => bills.find((b) => b.id === id)!;

  // Netting (ARV-25): when I owe someone and they owe me on different bills, it's one payment.
  const open = owedShares.filter((s) => s.status === "owed");
  const iOweTo = (id: string) => open.filter((s) => s.member_id === me.id && payerOf.get(s.bill_id) === id);
  const theyOweMe = (id: string) => open.filter((s) => s.member_id === id && payerOf.get(s.bill_id) === me.id);
  const nettedWith = [...new Set(open.filter((s) => s.member_id === me.id).map((s) => payerOf.get(s.bill_id)!))].filter((id) => theyOweMe(id).length > 0);
  const net = await Promise.all(
    nettedWith.map(async (id) => {
      const mine = iOweTo(id);
      const theirs = theyOweMe(id);
      const [d] = netDebts([...mine.map((x) => ({ from: me.id, to: id, cents: x.amount_cents })), ...theirs.map((x) => ({ from: id, to: me.id, cents: x.amount_cents }))]);
      const cents = !d ? 0 : d.from === me.id ? d.cents : -d.cents;
      return {
        with_id: id,
        with: first(id),
        net_cents: cents,
        amount: money(Math.abs(cents)),
        lines: [
          ...mine.map((x) => ({ text: `You owe ${first(id)} for ${billOf(x.bill_id).title}`, amount: money(x.amount_cents), minus: false })),
          ...theirs.map((x) => ({ text: `${first(id)} owes you for ${billOf(x.bill_id).title}`, amount: money(x.amount_cents), minus: true })),
        ],
        pay: cents > 0 ? await payidFor(billOf(mine[0]!.bill_id)) : null,
      };
    })
  );

  // Private reminders (ARV-24): only for the person they're about.
  const now = Date.now();
  const ageOf = (bill: Bill) => now - Date.parse(bill.created_at);
  const owe = await Promise.all(
    owedShares
      .filter((s) => s.member_id === me.id && s.status !== "confirmed" && !nettedWith.includes(payerOf.get(s.bill_id)!))
      .map(async (s) => {
        const bill = billOf(s.bill_id);
        return {
          bill_id: bill.id,
          title: bill.title,
          payer: first(bill.payer_member_id),
          amount_cents: s.amount_cents,
          amount: money(s.amount_cents),
          status: s.status === "says_paid" ? ("says_paid" as const) : ("owed" as const),
          pay: await payidFor(bill),
          reminder:
            s.status === "owed" && ageOf(bill) >= OWE_REMIND_AFTER_MS
              ? oweReminder(plan.vibe, money(s.amount_cents), first(bill.payer_member_id), bill.title, ageOf(bill) >= OWE_REMIND_AGAIN_MS)
              : null,
          receipt_url: receiptOf.get(bill.id) ?? null,
        };
      })
  );

  // Their confirm row shows the net amount: shares squared off when they said they'd paid.
  const offsetFor = (memberId: string, at: string | null) =>
    at ? shares.filter((x) => x.member_id === me.id && payerOf.get(x.bill_id) === memberId && x.confirmed_at === at).reduce((n, x) => n + x.amount_cents, 0) : 0;
  const iPaid = bills.filter((b) => b.payer_member_id === me.id);
  const paid = iPaid
    .filter((b) => !(b.split_mode === "roulette" && !b.roulette_loser_id))
    .map((b) => {
      const theirs = shares.filter((s) => s.bill_id === b.id && s.member_id !== me.id);
      return {
        bill_id: b.id,
        title: b.title,
        total: money(b.total_cents),
        total_cents: b.total_cents,
        square: theirs.filter((s) => s.status === "confirmed").length,
        of: theirs.length,
        receipt_url: receiptOf.get(b.id) ?? null,
        shares: theirs.map((s) => {
          const off = s.status === "says_paid" ? offsetFor(s.member_id, s.says_paid_at) : 0;
          const m = byId.get(s.member_id);
          return {
            ...person(s.member_id),
            amount_cents: s.amount_cents,
            amount: money(s.amount_cents),
            status: s.status,
            note:
              s.status === "says_paid"
                ? off > 0
                  ? `Says they've paid ${money(s.amount_cents - off)}, net of the ${money(off)} you owed them`
                  : "Says they've paid"
                : s.status === "confirmed"
                  ? "Paid"
                  : "Owes",
            mark_for_them: Boolean(m && !m.user_id && !m.guest_id),
          };
        }),
      };
    });

  const stillOwedToMe = iPaid.filter((b) => ageOf(b) >= TELL_PAYER_AFTER_MS).flatMap((b) => owedShares.filter((x) => x.bill_id === b.id && x.status === "owed").map((x) => first(x.member_id)));
  const spunBills = bills.filter((b) => b.split_mode === "roulette" && b.roulette_loser_id).sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    ...base,
    came: members.filter((m) => m.attended).map((m) => person(m.id)),
    spin: spinAllowed(await planType(plan.id)),
    currency,
    currency_locked: bills.length > 0 || allReceipts.length > 0,
    settled: { done: settled, of: owedShares.length },
    all_square: owedShares.length > 0 && settled === owedShares.length ? allSquare(plan.vibe) : null,
    payer_note: stillOwedToMe.length ? tellPayer(plan.vibe, [...new Set(stillOwedToMe)]) : null,
    owe,
    net,
    paid,
    spins: bills
      .filter((b) => b.split_mode === "roulette" && !b.roulette_loser_id)
      .map((b) => ({
        bill_id: b.id,
        title: b.title,
        total: money(b.total_cents),
        payer: first(b.payer_member_id),
        entrants: b.roulette_entrants.map(first),
        in: b.roulette_entrants.includes(me.id),
        is_payer: b.payer_member_id === me.id,
      })),
    spun: spunBills.map((b) => ({
      bill_id: b.id,
      title: b.title,
      names: b.roulette_entrants.map(first),
      loser_index: b.roulette_entrants.indexOf(b.roulette_loser_id!),
      loser: first(b.roulette_loser_id),
      amount: money(b.total_cents),
    })),
    tally: rouletteTally(spunBills).map((r) => ({
      ...person(r.memberId),
      name: first(r.memberId),
      you: r.memberId === me.id,
      line: r.lost === 0 ? `Dodged ${r.played} ${r.played === 1 ? "spin" : "spins"}` : `Lost ${r.lost} of ${r.played} · paid ${money(r.paidCents)}`,
      badge: r.lost > 0 ? (r.lost === r.played && r.played >= 2 ? "Cursed" : "Unlucky") : r.played >= 2 ? "Charmed" : null,
    })),
    receipts: allReceipts
      .filter((r) => !r.bill_id)
      .map((r) => {
        const isPayer = r.payer_member_id === me.id;
        return {
          id: r.id,
          title: r.title,
          payer: first(r.payer_member_id),
          is_payer: isPayer,
          photo_url: r.photo_path ? `/api/v1/plans/${slug}/bills/receipt/${r.id}/photo` : null,
          total_cents: r.total_cents,
          read_ok: r.read_ok,
          items: r.items.map((i) => {
            const who = r.claims.filter((c) => c.item_id === i.id).map((c) => c.member_id);
            // Balances are private: only the payer sees who had what.
            return { id: i.id, name: i.name, cents: i.cents, count: who.length, mine: who.includes(me.id), ...(isPayer ? { who: who.map(person) } : {}) };
          }),
        };
      }),
  };
}

/**
 * What the app's plan screen offers for money (`PlanDetail.bills`): wrap-up for hosts, and the
 * bills screen for people who came, with the web's My plans line ("You owe $12.").
 */
export async function billsEntry(view: NonNullable<Awaited<ReturnType<typeof loadPlan>>>): Promise<{ wrap: "ready" | "early" | "done" | null; open: boolean; line: string | null; card: { mine: string | null; to_me: string | null; settled: number; total: number } | null } | null> {
  const { plan, me, isHost } = view;
  if (!me || plan.status === "cancelled") return null;
  const ws = wrapState(plan);
  const wrap = !isHost ? null : plan.status === "wrapped" ? "done" : ws === "no" ? null : ws;
  const open = plan.status === "wrapped" && extraOn(plan, "bills") && Boolean(me.attended);
  let line: string | null = null;
  let card: { mine: string | null; to_me: string | null; settled: number; total: number } | null = null;
  if (open) {
    const [bills, shares] = await Promise.all([store.listBills(plan.id), store.listShares(plan.id)]);
    const payerOf = new Map(bills.map((b) => [b.id, b.payer_member_id]));
    const owing = shares.filter((x) => x.status !== "confirmed" && x.amount_cents > 0 && x.member_id !== payerOf.get(x.bill_id));
    const iOwe = owing.filter((x) => x.member_id === me.id).reduce((n, x) => n + x.amount_cents, 0);
    const toMe = owing.filter((x) => payerOf.get(x.bill_id) === me.id).reduce((n, x) => n + x.amount_cents, 0);
    const money = (c: number) => formatAud(c, planCurrency(bills) ?? DEFAULT_CURRENCY);
    line = iOwe > 0 ? youOwe(plan.vibe, money(iOwe)) : toMe > 0 ? owedToYou(plan.vibe, money(toMe)) : bills.length ? null : "Paid for something? Add it here.";
    const all = shares.filter((x) => x.amount_cents > 0 && x.member_id !== payerOf.get(x.bill_id));
    if (bills.length) card = { mine: iOwe > 0 ? money(iOwe) : null, to_me: toMe > 0 ? money(toMe) : null, settled: all.length - owing.length, total: all.length };
  }
  if (!wrap && !open) return null;
  return { wrap, open, line, card };
}
