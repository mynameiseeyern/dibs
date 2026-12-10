import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BillsAction, BillsDetail, PayTo } from "@dibs/shared/bills-api";
import { formatAud } from "@dibs/shared/bills";
import { BillSettled, BillSplit } from "@/components/dibby/bill-split";
import * as Card from "@/components/dibby/card";
import { Monogram } from "@/components/dibby/monogram";
import { TopBar } from "@/components/dibby/top-bar";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import * as LinkButton from "@/components/ui/link-button";
import { toast } from "@/components/ui/toast";
import { billsAction, getBills, receiptImage } from "@/lib/bills";
import { copyText } from "@/lib/copy";
import { cn } from "@/utils/cn";

type Detail = BillsDetail;
type Run = (key: string, body: BillsAction, ok?: string) => Promise<boolean>;

/**
 * Square up, in the app: the web's /p/[slug]/bills with the same privacy rules, worked out on the
 * server (BillsDetail). You see your own share and the PayID to pay; the payer sees their bill;
 * everyone else sees "4 of 6 settled". Dibby never touches the money.
 */
export default function Bills() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    return getBills(slug)
      .then((d) => (setDetail(d), setError(null)))
      .catch((e) => setError((e as Error).message));
  }, [slug]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  // Someone else might tap an item or say they've paid: check again every so often while it's open.
  useEffect(() => {
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  const run: Run = async (key, body, ok) => {
    setBusy(key);
    try {
      setDetail(await billsAction(slug, body));
      if (ok) {
        toast.success(ok);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      return true;
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!detail)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="Bills" />
        {error ? <Text className="p-4 text-paragraph-md text-text-sub-600">{error}</Text> : <ActivityIndicator className="mt-8" />}
      </SafeAreaView>
    );

  const { me } = detail;
  if (!me?.attended || detail.plan.status !== "wrapped" || !detail.plan.bills_on)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="Bills" />
        <View className="gap-3 p-4">
          <Text className="text-title-h4 text-text-strong-950">Bills are just for people who came</Text>
          <Text className="text-paragraph-md text-text-sub-600">
            {me?.host ? "Wrap the plan up first: tick who came, then bills open up." : "If you were there, ask the host to tick you in."}
          </Text>
          {me?.host && detail.wrap ? (
            <Button.Root block onPress={() => router.push(`/p/${slug}/wrap`)}>
              Wrap it up
            </Button.Root>
          ) : null}
        </View>
      </SafeAreaView>
    );

  const empty = !detail.owe.length && !detail.net.length && !detail.paid.length && !detail.spins.length && !detail.spun.length && !detail.receipts.length;

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar
        title="Bills"
        right={
          me.host ? (
            <LinkButton.Root variant="primary" onPress={() => router.push(`/p/${slug}/wrap`)}>
              Who came
            </LinkButton.Root>
          ) : undefined
        }
      />
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-8"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load().finally(() => setRefreshing(false)))} />}
      >
        <View className="gap-1">
          <Text className="text-label-sm uppercase text-text-sub-600">{detail.plan.title} · square up</Text>
          <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
            {detail.all_square ? "Money square." : "Bills"}
          </Text>
        </View>

        {detail.settled.of > 0 ? <BillSettled settled={detail.settled.done} of={detail.settled.of} /> : null}

        {detail.all_square ? (
          <Card.Root variant="sticker">
            <View className="flex-row items-center gap-2">
              <Icon name="checkbox-circle-fill" className="text-[20px] leading-[20px] text-success-base" />
              <Text className="text-label-md text-text-strong-950">All squared up</Text>
            </View>
            <Card.Text>{detail.all_square}</Card.Text>
          </Card.Root>
        ) : null}

        {detail.payer_note ? (
          <View className="flex-row gap-2 rounded-lg bg-information-lighter p-3">
            <Icon name="eye-off-line" className="text-[18px] leading-[20px] text-information-dark" />
            <Text className="flex-1 text-paragraph-sm text-information-dark">{detail.payer_note}</Text>
          </View>
        ) : null}

        {detail.receipts.map((r) => (
          <ReceiptCard key={r.id} r={r} run={run} busy={busy} currency={detail.currency} />
        ))}

        {detail.spun.map((s, i) => (
          <Card.Root key={s.bill_id} variant={i === 0 ? "violet" : "default"}>
            <Text className={cn("text-label-sm uppercase", i === 0 ? "text-static-white" : "text-text-sub-600")}>Spin the wheel · {s.title}</Text>
            <Card.Title>
              {s.loser} pays the lot: {s.amount}
            </Card.Title>
            <Card.Text>{s.names.length} were in: {s.names.join(", ")}</Card.Text>
          </Card.Root>
        ))}

        {detail.net.map((n) => (
          <Card.Root key={n.with_id}>
            <Text className="text-label-sm uppercase text-text-sub-600">You and {n.with} · netted</Text>
            <Card.Title>{n.net_cents > 0 ? `Pay ${n.with} ${n.amount}` : n.net_cents < 0 ? `${n.with} pays you ${n.amount}` : `You and ${n.with} are square`}</Card.Title>
            <View>
              {n.lines.map((l, i) => (
                <View key={i} className="flex-row justify-between gap-3 border-t border-stroke-soft-200 py-2">
                  <Text className="flex-1 text-paragraph-sm text-text-sub-600">{l.text}</Text>
                  <Text className="text-number-sm text-text-strong-950">
                    {l.minus ? "−" : ""}
                    {l.amount}
                  </Text>
                </View>
              ))}
            </View>
            {n.net_cents > 0 && n.pay ? (
              <>
                <PayRows pay={n.pay} cents={n.net_cents} title={detail.plan.title} />
                <Card.Text>You each paid for something, so it&rsquo;s one payment instead of two. Dibby never touches the money.</Card.Text>
                <Button.Root block disabled={busy !== null} onPress={() => run(`net:${n.with_id}`, { action: "settle_net", with: n.with_id }, "Marked as paid")}>
                  <Button.Icon name="check-line" />
                  I&rsquo;ve paid {n.with} {n.amount}
                </Button.Root>
              </>
            ) : n.net_cents > 0 ? (
              <Card.Text>{n.with} hasn&rsquo;t said how to pay them yet.</Card.Text>
            ) : n.net_cents === 0 ? (
              <Button.Root block disabled={busy !== null} onPress={() => run(`net:${n.with_id}`, { action: "settle_net", with: n.with_id }, "Square")}>
                <Button.Icon name="check-double-line" />
                It cancels out. Call it square
              </Button.Root>
            ) : (
              <Card.Text>{n.with} sees the same thing and pays you the difference.</Card.Text>
            )}
          </Card.Root>
        ))}

        {detail.owe.map((o) => (
          <Card.Root key={o.bill_id} variant={o.status === "owed" ? "sticker" : "default"}>
            <Text className="text-label-sm uppercase text-text-sub-600">{o.title}</Text>
            <Card.Title>
              You owe {o.payer} {o.amount}
            </Card.Title>
            {o.receipt_url ? <ReceiptThumb url={o.receipt_url} /> : null}
            {o.reminder ? (
              <View className="flex-row gap-2 rounded-lg bg-information-lighter p-3">
                <Icon name="notification-3-line" className="text-[18px] leading-[20px] text-information-dark" />
                <Text className="flex-1 text-paragraph-sm text-information-dark">{o.reminder}</Text>
              </View>
            ) : null}
            {o.status === "says_paid" ? (
              <View className="flex-row gap-2 rounded-lg bg-success-lighter p-3">
                <Icon name="time-line" className="text-[18px] leading-[20px] text-success-dark" />
                <Text className="flex-1 text-paragraph-sm text-success-dark">Marked as paid. Waiting on {o.payer} to confirm.</Text>
              </View>
            ) : o.pay ? (
              <>
                <PayRows pay={o.pay} cents={o.amount_cents} title={detail.plan.title} />
                <Card.Text>Pay from your banking app. Dibby never touches the money.</Card.Text>
                <Button.Root block disabled={busy !== null} onPress={() => run(`paid:${o.bill_id}`, { action: "says_paid", bill_id: o.bill_id }, `Told ${o.payer}`)}>
                  <Button.Icon name="check-line" />
                  I&rsquo;ve paid {o.payer}
                </Button.Root>
              </>
            ) : (
              <Card.Text>{o.payer} hasn&rsquo;t said how to pay them yet.</Card.Text>
            )}
          </Card.Root>
        ))}

        {detail.spins.map((s) => (
          <Card.Root key={s.bill_id}>
            <Text className="text-label-sm uppercase text-text-sub-600">Spin the wheel · {s.title}</Text>
            <Card.Title>Loser pays the lot: {s.total}</Card.Title>
            <Card.Text>{s.entrants.length === 0 ? "Nobody's in yet." : `${s.entrants.length} in: ${s.entrants.join(", ")}`}</Card.Text>
            <Button.Root
              block
              variant={s.in ? "neutral" : "primary"}
              mode={s.in ? "stroke" : "filled"}
              disabled={busy !== null}
              onPress={() => run(`spin-in:${s.bill_id}`, { action: "toggle_spin", bill_id: s.bill_id }, s.in ? "You're out" : "You're in")}
            >
              {s.in ? "Actually, I'm out" : "I'm in"}
            </Button.Root>
            {!s.in ? <Card.Text>Sit it out and you just pay your share.</Card.Text> : null}
            {s.is_payer ? (
              <Button.Root
                block
                disabled={busy !== null || s.entrants.length < 2}
                onPress={() => run(`spin:${s.bill_id}`, { action: "spin", bill_id: s.bill_id })}
              >
                <Button.Icon name="refresh-line" />
                {s.entrants.length < 2 ? "Need 2 people to spin" : busy === `spin:${s.bill_id}` ? "Spinning…" : "Spin it"}
              </Button.Root>
            ) : null}
          </Card.Root>
        ))}

        {detail.paid.map((p) => (
          <View key={p.bill_id} className="gap-2">
            <BillSplit
              title={p.title}
              payerName="You"
              totalCents={p.total_cents}
              currency={detail.currency}
              rows={p.shares.map((s) => ({
                id: s.id,
                name: s.name,
                colour: s.colour,
                note: s.note,
                state: s.status === "confirmed" ? { kind: "square" } : s.status === "says_paid" ? { kind: "paid-waiting" } : { kind: "owes", cents: s.amount_cents },
                action:
                  s.status === "says_paid" || (s.status === "owed" && s.mark_for_them) ? (
                    <Button.Root
                      size="small"
                      variant="primary"
                      mode="lighter"
                      disabled={busy !== null}
                      accessibilityLabel={s.status === "says_paid" ? `Confirm ${s.name.split(" ")[0]} paid` : `${s.name.split(" ")[0]} paid you ${s.amount}`}
                      onPress={() => run(`confirm:${p.bill_id}:${s.id}`, { action: "confirm", bill_id: p.bill_id, member_id: s.id }, "Square")}
                    >
                      {s.status === "says_paid" ? "Confirm" : `Got ${s.amount}`}
                    </Button.Root>
                  ) : undefined,
              }))}
              footer={
                <View className="gap-2">
                  {p.shares.length === 0 ? <Text className="text-paragraph-sm text-text-sub-600">Nobody owes you on this one.</Text> : null}
                  <Text className="text-paragraph-sm text-text-sub-600">
                    {p.square} of {p.of} square · {p.total} all up
                  </Text>
                  {p.receipt_url ? <ReceiptThumb url={p.receipt_url} /> : null}
                </View>
              }
            />
          </View>
        ))}

        {detail.tally.length ? (
          <Card.Root>
            <Text className="text-label-sm uppercase text-text-sub-600">Wheel record</Text>
            {detail.tally.map((t) => (
              <View key={t.id} className="min-h-12 flex-row items-center gap-3">
                <Monogram name={t.name} colour={t.colour} size={32} />
                <View className="flex-1">
                  <Text className="text-label-md text-text-strong-950">
                    {t.name}
                    {t.you ? " (you)" : ""}
                  </Text>
                  <Text className="text-paragraph-sm text-text-sub-600">{t.line}</Text>
                </View>
                {t.badge ? (
                  <View className={cn("rounded-full px-2 py-0.5", t.badge === "Charmed" ? "bg-success-lighter" : "bg-warning-lighter")}>
                    <Text className={cn("text-label-xs", t.badge === "Charmed" ? "text-success-dark" : "text-warning-dark")}>{t.badge}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </Card.Root>
        ) : null}

        {empty ? (
          <View className="items-center gap-2 py-8">
            <Icon name="receipt-line" className="text-[32px] leading-[32px] text-text-soft-400" />
            <Text className="text-center text-paragraph-md text-text-sub-600">No bills yet. Whoever paid adds it, and everyone sees what they owe.</Text>
          </View>
        ) : null}
      </ScrollView>
      <View className="border-t border-stroke-soft-200 bg-bg-white-0 p-4">
        <Button.Root size="large" block onPress={() => router.push(`/p/${slug}/add-bill`)}>
          <Button.Icon name="add-line" />I paid for something
        </Button.Root>
      </View>
    </SafeAreaView>
  );
}

/**
 * Who to pay, how (PayID, FPS, PayPal…), the amount and a reference. Tap one to copy it, then flick
 * to the banking app and paste; a link (PayPal.Me…) opens, and holding it copies the link.
 */
function PayRows({ pay, cents, title }: { pay: PayTo; cents: number; title: string }) {
  const ref = `Dibby ${title}`.slice(0, 35);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = async (label: string, value: string) => {
    if (await copyText(value)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCopied(label);
      toast.success(`${label} copied`);
    }
  };
  const rows: [string, string, string | null][] = [
    ["Pay to", pay.name, null],
    [pay.label ?? "PayID", pay.payid, pay.link ?? null],
    ["Amount", (cents / 100).toFixed(2), null],
    ["Reference", ref, null],
  ];
  return (
    <View className="overflow-hidden rounded-lg border border-stroke-soft-200">
      {rows.map(([label, value, link], i) => (
        <Pressable
          key={label}
          accessibilityRole={link ? "link" : "button"}
          accessibilityLabel={link ? `${label}: ${value}. Tap to open, hold to copy` : `${label}: ${value}. Tap to copy`}
          onPress={() => (link ? Linking.openURL(link).catch(() => copy(label, link)) : copy(label, value))}
          onLongPress={link ? () => copy(label, link) : undefined}
          className={cn("min-h-12 flex-row items-center gap-3 px-3 py-2 active:bg-bg-weak-50", i > 0 && "border-t border-stroke-soft-200")}
        >
          <View className="flex-1">
            <Text className="text-paragraph-xs text-text-sub-600">{label}</Text>
            <Text className={cn("text-label-md text-text-strong-950", label === "Amount" && "text-number-md")}>{value}</Text>
          </View>
          {copied === label ? (
            <Icon name="check-line" className="text-[18px] leading-[18px] text-success-base" />
          ) : (
            <Icon name={link ? "external-link-line" : "file-copy-line"} className="text-[18px] leading-[18px] text-text-soft-400" />
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** The receipt a bill came from, as you. Tap for the full photo. */
function ReceiptThumb({ url }: { url: string }) {
  const [src, setSrc] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    receiptImage(url).then(setSrc);
  }, [url]);
  if (!src) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={big ? "Make the receipt smaller" : "See the receipt"} onPress={() => setBig(!big)} className="self-stretch">
      <View className={cn("overflow-hidden rounded-lg border border-stroke-soft-200 bg-bg-weak-50", big ? "h-[520px]" : "h-20 w-16")}>
        <Image source={src} contentFit={big ? "contain" : "cover"} style={{ width: "100%", height: "100%" }} accessibilityIgnoresInvertColors />
      </View>
      {!big ? <Text className="pt-1 text-paragraph-xs text-primary-dark">See the receipt</Text> : null}
    </Pressable>
  );
}

/**
 * A receipt still being tapped (ARV-33): tap what you had; shared items split between whoever
 * tapped. You see how many tapped each item and your own share; only the payer sees who had what,
 * fixes items and the total, and splits it into a bill.
 */
function ReceiptCard({ r, run, busy, currency = "AUD" }: { r: Detail["receipts"][number]; run: Run; busy: string | null; currency?: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [total, setTotal] = useState(r.total_cents ? (r.total_cents / 100).toFixed(2) : "");
  const subtotal = r.items.reduce((n, i) => n + i.cents, 0);
  const left = r.items.filter((i) => i.count === 0).length;
  const mine = r.items.reduce((n, i) => (i.mine ? n + i.cents / Math.max(1, i.count) : n), 0);
  const scaled = r.total_cents && subtotal ? (mine * r.total_cents) / subtotal : mine;
  const extra = r.total_cents !== null ? r.total_cents - subtotal : null;

  return (
    <Card.Root variant="sticker">
      <View className="flex-row items-start gap-3">
        <View className="flex-1 gap-0.5">
          <Text className="text-label-sm uppercase text-primary-dark">{r.is_payer ? "You paid" : `${r.payer} paid`} · receipt</Text>
          <Card.Title>{r.title}</Card.Title>
        </View>
      </View>
      {r.photo_url ? <ReceiptThumb url={r.photo_url} /> : null}
      <Card.Text>
        {r.items.length === 0
          ? r.is_payer
            ? r.read_ok
              ? "Nothing on it yet. Add the items below."
              : "Dibby couldn't read this one. Add the items below, then everyone taps what they had."
            : `Waiting on ${r.payer} to add the items.`
          : left
            ? `Tap what you had. Shared something? Everyone who had it taps it. ${left} still to tap.`
            : "Everything's tapped."}
      </Card.Text>

      <View>
        {r.items.map((i) => (
          <View key={i.id} className="border-t border-stroke-soft-200">
            <View className="flex-row items-center">
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: i.mine }}
                accessibilityLabel={`${i.name}, ${formatAud(i.cents, currency)}${i.count ? `, ${i.count} had it` : ", nobody yet"}`}
                disabled={busy !== null}
                onPress={() => {
                  Haptics.selectionAsync();
                  run(`tap:${i.id}`, { action: "receipt_tap", receipt_id: r.id, item_id: i.id });
                }}
                className="min-h-14 flex-1 flex-row items-center gap-3 py-2 active:opacity-70"
              >
                <Icon name={i.mine ? "checkbox-circle-fill" : "checkbox-blank-circle-line"} className={cn("text-[22px] leading-[22px]", i.mine ? "text-primary-base" : "text-text-soft-400")} />
                <View className="flex-1">
                  <Text className="text-label-md text-text-strong-950">{i.name}</Text>
                  <Text className="text-paragraph-xs text-text-sub-600">
                    {i.count === 0 ? "Nobody yet" : i.count === 1 ? (i.mine ? "Just you" : "1 person") : `Split ${i.count} ways${i.mine ? ", you're in" : ""}`}
                  </Text>
                </View>
                {i.who?.length ? (
                  <View className="flex-row">
                    {i.who.slice(0, 3).map((p, n) => (
                      <Monogram key={p.id} name={p.name} colour={p.colour} className={n ? "-ml-2" : undefined} />
                    ))}
                  </View>
                ) : null}
                <Text className="text-number-md text-text-strong-950">{formatAud(i.cents, currency)}</Text>
              </Pressable>
              {r.is_payer ? (
                <Button.Root
                  size="small"
                  variant="neutral"
                  mode="ghost"
                  iconOnly
                  accessibilityLabel={`Change ${i.name}`}
                  onPress={() => {
                    setEditing(editing === i.id ? null : i.id);
                    setName(i.name);
                    setPrice((i.cents / 100).toFixed(2));
                  }}
                >
                  <Button.Icon name="pencil-line" />
                </Button.Root>
              ) : null}
            </View>
            {r.is_payer && editing === i.id ? (
              <View className="gap-2 pb-3">
                <ItemFields name={name} price={price} setName={setName} setPrice={setPrice} />
                <View className="flex-row gap-2">
                  <Button.Root
                    size="small"
                    className="flex-1"
                    disabled={busy !== null}
                    onPress={async () => (await run(`edit:${i.id}`, { action: "receipt_edit", receipt_id: r.id, item_id: i.id, name, price })) && setEditing(null)}
                  >
                    Save
                  </Button.Root>
                  <Button.Root
                    size="small"
                    variant="error"
                    mode="ghost"
                    disabled={busy !== null}
                    onPress={async () => (await run(`remove:${i.id}`, { action: "receipt_remove", receipt_id: r.id, item_id: i.id })) && setEditing(null)}
                  >
                    Remove
                  </Button.Root>
                </View>
              </View>
            ) : null}
          </View>
        ))}
      </View>

      {r.is_payer && editing === "new" ? (
        <View className="gap-2">
          <ItemFields name={name} price={price} setName={setName} setPrice={setPrice} />
          <Button.Root
            size="small"
            disabled={busy !== null || !name.trim() || !price.trim()}
            onPress={async () => (await run("add", { action: "receipt_add", receipt_id: r.id, name, price })) && (setName(""), setPrice(""))}
          >
            Add item
          </Button.Root>
        </View>
      ) : r.is_payer ? (
        <LinkButton.Root variant="primary" className="self-start" onPress={() => (setEditing("new"), setName(""), setPrice(""))}>
          <LinkButton.Icon name="add-line" />
          Add an item
        </LinkButton.Root>
      ) : null}

      <View className="gap-2 border-t border-stroke-soft-200 pt-3">
        <Row label="Items" value={formatAud(subtotal, currency)} />
        {extra !== null && extra !== 0 ? <Row label={extra > 0 ? "Tax, surcharge and tip, shared by what you had" : "Discount, shared by what you had"} value={formatAud(Math.abs(extra), currency)} /> : null}
        {r.is_payer ? (
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-paragraph-sm text-text-strong-950">Total on the receipt</Text>
            <View className="w-28">
              <Input.Root size="small">
                <Input.Wrapper>
                  <Input.Input value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder="0.00" accessibilityLabel="Total on the receipt" />
                </Input.Wrapper>
              </Input.Root>
            </View>
            <Button.Root size="small" variant="neutral" mode="ghost" disabled={busy !== null} onPress={() => run("total", { action: "receipt_total", receipt_id: r.id, total }, "Total saved")}>
              Save
            </Button.Root>
          </View>
        ) : (
          <Row label="Total" value={r.total_cents ? formatAud(r.total_cents, currency) : "–"} strong />
        )}
      </View>

      {mine > 0 ? (
        <View className="self-start rounded-full bg-primary-lighter px-3 py-1">
          <Text className="text-label-sm text-primary-dark">You&rsquo;re at {formatAud(Math.round(scaled), currency)} so far</Text>
        </View>
      ) : null}

      {r.is_payer ? (
        <View className="gap-2">
          <Button.Root
            block
            disabled={busy !== null || r.items.length === 0 || left > 0 || !r.total_cents}
            onPress={() => run("split", { action: "receipt_split", receipt_id: r.id }, "Split. Everyone can see what they owe now.")}
          >
            <Button.Icon name="scissors-cut-line" />
            {left ? (left === 1 ? "Split it once the last item's tapped" : `Split it once ${left} more are tapped`) : !r.total_cents ? "Add the total to split it" : "Split it"}
          </Button.Root>
          <LinkButton.Root variant="gray" className="self-start" disabled={busy !== null} onPress={() => run("discard", { action: "receipt_discard", receipt_id: r.id }, "Thrown away")}>
            Throw it away
          </LinkButton.Root>
        </View>
      ) : null}
    </Card.Root>
  );
}

function ItemFields({ name, price, setName, setPrice }: { name: string; price: string; setName: (s: string) => void; setPrice: (s: string) => void }) {
  return (
    <View className="flex-row gap-2">
      <View className="flex-1">
        <Input.Root size="small">
          <Input.Wrapper>
            <Input.Input value={name} onChangeText={setName} placeholder="Item" maxLength={60} accessibilityLabel="Item" />
          </Input.Wrapper>
        </Input.Root>
      </View>
      <View className="w-28">
        <Input.Root size="small">
          <Input.Wrapper>
            <Input.Input value={price} onChangeText={setPrice} placeholder="0.00" keyboardType="decimal-pad" accessibilityLabel="Price" />
          </Input.Wrapper>
        </Input.Root>
      </View>
    </View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className={cn("flex-1 text-paragraph-sm", strong ? "text-text-strong-950" : "text-text-sub-600")}>{label}</Text>
      <Text className={cn(strong ? "text-number-md" : "text-number-sm", "text-text-strong-950")}>{value}</Text>
    </View>
  );
}
