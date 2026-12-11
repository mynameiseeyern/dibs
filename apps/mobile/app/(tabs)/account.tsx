import {
  Children,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AccountInfo } from "@dibs/shared/api";
import * as Card from "@/components/dibby/card";
import { TopBar } from "@/components/dibby/top-bar";
import { useTabBar } from "@/components/dibby/tab-bar";
import * as Avatar from "@/components/ui/avatar";
import * as Button from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import * as LinkButton from "@/components/ui/link-button";
import * as Modal from "@/components/ui/modal";
import * as SegmentedControl from "@/components/ui/segmented-control";
import * as Switch from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import {
  deleteAccount,
  getAccount,
  resetCalendarLink,
  setBetaUpdates,
} from "@/lib/api";
import { useSession } from "@/lib/session";
import { getThemeChoice, setThemeChoice, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/utils/cn";
import { isPayMethod, METHOD } from "@dibs/shared/pay-methods";

/**
 * Your account, laid out like iOS Settings: who you are at the top, then short grouped rows.
 * Anything with more to say (the calendar feed, deleting) opens a sheet instead of sitting
 * open on the page. Legal links and the plans list live in the "You" sheet, so they're not here.
 */
export default function Account() {
  const { state, signOut, hasGuestPass, setGuestPass } = useSession();
  const [info, setInfo] = useState<AccountInfo | null>(null);

  useFocusEffect(
    useCallback(() => {
      getAccount()
        .then(setInfo)
        .catch(() => setInfo(null));
      // Fetch again when who's on the phone changes (signing in or out, forgetting a guest).
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.status, hasGuestPass]),
  );

  const signedIn = state.status === "signedIn";
  const tabBar = useTabBar();
  const meName =
    signedIn && state.me?.name
      ? `${state.me.name.first} ${state.me.name.last}`.trim()
      : null;
  const name = info?.name ?? meName;
  const kind =
    info?.kind ?? (signedIn ? "account" : hasGuestPass ? "guest" : "none");
  const email = info?.email ?? (signedIn ? state.me?.email : null) ?? null;
  const record = info?.record;

  return (
    <View className="flex-1 bg-bg-weak-50">
      <TopBar title={kind === "guest" ? "You" : "Your account"} back={!tabBar} />
      <SafeAreaView className="flex-1" edges={tabBar ? [] : ["bottom"]}>
        <ScrollView contentContainerClassName="gap-6 px-4 pb-8 pt-2">
          {!name ? (
            <View className="gap-3">
              <Text
                accessibilityRole="header"
                className="text-title-h3 text-text-strong-950"
              >
                You&rsquo;re not signed in
              </Text>
              <Text className="text-paragraph-md text-text-sub-600">
                Sign in to see your plans, or open a plan link from the group
                chat.
              </Text>
              <Button.Root
                size="large"
                block
                onPress={() => router.push("/sign-in")}
              >
                Sign in
              </Button.Root>
            </View>
          ) : (
            <View className="items-center gap-1 pt-2">
              <View className="mb-2">
                <Avatar.Root size="80" color="violet" name={name} />
              </View>
              <Text
                accessibilityRole="header"
                className="text-center text-title-h4 text-text-strong-950"
              >
                {name}
              </Text>
              <Text className="text-paragraph-sm text-text-sub-600">
                {kind === "account"
                  ? (email ?? "Signed in")
                  : "On this phone, no account yet"}
              </Text>
              {kind === "account" ? (
                <LinkButton.Root
                  variant="primary"
                  className="mt-1"
                  onPress={() => router.push("/name")}
                >
                  Change name
                </LinkButton.Root>
              ) : null}
            </View>
          )}

          {kind === "guest" && name ? (
            <Card.Root>
              <Text
                accessibilityRole="header"
                className="text-title-h5 text-text-strong-950"
              >
                Keep your plans on every device
              </Text>
              <Text className="text-paragraph-sm text-text-sub-600">
                Add your email and your plans come with you. We only use it to
                sign you in.
              </Text>
              <Button.Root
                size="large"
                block
                onPress={() => router.push("/sign-in")}
              >
                Email me a link
              </Button.Root>
            </Card.Root>
          ) : null}

          {name ? (
            <Group label="Settings">
              <View className="gap-3 px-4 py-3">
                <Text className="text-label-md text-text-strong-950">
                  Appearance
                </Text>
                <ThemePicker />
              </View>
              {kind === "account" && info ? (
                <Emails
                  key={String(info.beta_updates)}
                  info={info}
                  onChange={setInfo}
                />
              ) : null}
              {kind === "account" && info?.calendar_url ? (
                <Calendar url={info.calendar_url} onChange={setInfo} />
              ) : null}
            </Group>
          ) : null}

          {record ? (
            <Group label="Card roulette">
              <Row
                icon="donut-chart-line"
                label={
                  record.lost === 0
                    ? `Dodged ${record.played} ${record.played === 1 ? "spin" : "spins"}`
                    : `Lost ${record.lost} of ${record.played}`
                }
                detail={
                  record.lost === 0
                    ? "Not a cent from a spin. Charmed."
                    : `${record.paid} paid from losing spins. ${record.lost === record.played && record.played >= 2 ? "Cursed." : "Could be worse."}`
                }
              />
            </Group>
          ) : null}

          {name && kind === "account" ? (
            <Group label="Bills">
              <Row
                icon="bank-line"
                label="Getting paid back"
                detail={state.status === "signedIn" && state.me?.pay ? `${METHOD[isPayMethod(state.me.pay.method) ? state.me.pay.method : "payid"].label} · ${state.me.pay.value}` : "Add it once and it's filled in on every bill"}
                chevron
                onPress={() => router.push("/pay")}
              />
            </Group>
          ) : null}

          {name && kind === "account" ? (
            <Group>
              <Row icon="megaphone-line" label="Updates" chevron onPress={() => router.push("/inbox")} />
              <Row icon="feedback-line" label="Send feedback" chevron onPress={() => router.push("/inbox/new")} />
            </Group>
          ) : null}

          {name && kind === "account" ? (
            <Group>
              <Row
                icon="user-shared-line"
                label="Switch account"
                chevron
                onPress={async () => {
                  await signOut();
                  router.replace("/sign-in");
                }}
              />
              <Row
                icon="logout-box-r-line"
                label="Sign out"
                onPress={async () => {
                  await signOut();
                  router.replace("/");
                }}
              />
            </Group>
          ) : null}

          {name && kind === "guest" ? (
            <Group>
              <Row
                icon="login-box-line"
                label="I have an account"
                chevron
                onPress={() => router.push("/sign-in")}
              />
              <Row
                icon="logout-box-r-line"
                label={`Not ${name.split(" ")[0]}? Forget me on this phone`}
                onPress={async () => {
                  await setGuestPass(null);
                  router.replace("/");
                }}
              />
            </Group>
          ) : null}

          {name && kind === "account" ? (
            <DeleteAccount onDeleted={signOut} />
          ) : null}

          {__DEV__ ? (
            <LinkButton.Root
              variant="gray"
              className="self-center"
              onPress={() => router.push("/ui")}
            >
              Components
            </LinkButton.Root>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** A titled group of rows on a white card, dividers between rows. */
function Group({ label, children }: { label?: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View className="gap-2">
      {label ? (
        <Text className="px-1 text-subheading-xs uppercase text-text-soft-400">
          {label}
        </Text>
      ) : null}
      <View className="overflow-hidden rounded-lg border border-stroke-soft-200 bg-bg-white-0">
        {rows.map((row, i) => (
          <View
            key={i}
            className={cn(i > 0 && "border-t border-stroke-soft-200")}
          >
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

/** One settings row: icon, label, an optional line under it, and a switch or chevron on the right. */
function Row({
  icon,
  label,
  detail,
  right,
  chevron,
  tone = "default",
  onPress,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  right?: ReactNode;
  chevron?: boolean;
  tone?: "default" | "error";
  onPress?: () => void;
}) {
  const body = (
    <>
      <Icon
        name={icon}
        className={cn(
          "text-[20px] leading-[22px]",
          tone === "error" ? "text-error-base" : "text-text-sub-600",
        )}
      />
      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          className={cn(
            "text-label-md",
            tone === "error" ? "text-error-base" : "text-text-strong-950",
          )}
        >
          {label}
        </Text>
        {detail ? (
          <Text className="text-paragraph-xs text-text-sub-600">{detail}</Text>
        ) : null}
      </View>
      {right}
      {chevron ? (
        <Icon
          name="arrow-right-s-line"
          className="text-[20px] leading-[22px] text-text-soft-400"
        />
      ) : null}
    </>
  );
  const cls = "min-h-14 flex-row items-center gap-3 px-4 py-3";
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={cn(cls, "active:bg-bg-soft-200")}
    >
      {body}
    </Pressable>
  ) : (
    <View className={cls}>{body}</View>
  );
}

/** The web's "Emails from Dibby" card: Beta updates, saved as soon as the switch moves. */
function Emails({
  info,
  onChange,
}: {
  info: AccountInfo;
  onChange: (i: AccountInfo) => void;
}) {
  const [on, setOn] = useState(Boolean(info.beta_updates));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function flip(v: boolean) {
    setOn(v);
    setBusy(true);
    setError(null);
    try {
      onChange(await setBetaUpdates(v));
    } catch (e) {
      setOn(!v);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Row
      icon="mail-line"
      label="Beta update emails"
      detail={
        error ??
        (!info.email
          ? "Add an email to your account to get these."
          : on
            ? `To ${info.email} when we ship something new.`
            : "A short email when we ship something new.")
      }
      right={
        <Switch.Root
          checked={on}
          onCheckedChange={flip}
          disabled={busy || !info.email}
          accessibilityLabel="Beta update emails"
        />
      }
    />
  );
}

/** The web's "Your calendar" card (CalendarFeed): subscribe, Google, copy, reset. */
function Calendar({
  url,
  onChange,
}: {
  url: string;
  onChange: (i: AccountInfo) => void;
}) {
  const webcal = url.replace(/^https?:\/\//, "webcal://");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [reset, setReset] = useState(false);
  return (
    <>
      <Row
        icon="calendar-check-line"
        label="Calendar"
        detail="Your locked-in plans, in your phone's calendar"
        chevron
        onPress={() => setOpen(true)}
      />
      <Modal.Root open={open} onOpenChange={setOpen}>
        <Modal.Content>
          <Modal.Header
            icon="calendar-check-line"
            title="Plans in your calendar"
            description="Your plans land in your calendar once they're locked in, and update if anything changes. If a plan's called off or you can't go, it disappears."
          />
          <Modal.Body className="gap-3">
            <Button.Root
              size="large"
              block
              onPress={() => Linking.openURL(webcal)}
            >
              <Button.Icon name="calendar-check-line" />
              Subscribe in Calendar
            </Button.Root>
            <Button.Root
              variant="neutral"
              mode="stroke"
              size="large"
              block
              onPress={() => Linking.openURL(google)}
            >
              <Button.Icon name="google-line" />
              Add to Google Calendar
            </Button.Root>
            <Button.Root
              variant="neutral"
              mode="ghost"
              block
              // The share sheet has Copy, and needs no new native module (that'd mean a new build).
              onPress={() => Share.share({ message: url })}
            >
              <Button.Icon name="share-line" />
              Share link for another calendar
            </Button.Root>
            <Text className="text-paragraph-xs text-text-sub-600">
              Updates about every hour (Google takes longer). Don&rsquo;t share
              this link, since anyone who has it can see your plans.{" "}
              <Text
                accessibilityRole="button"
                onPress={() => {
                  setOpen(false);
                  setReset(true);
                }}
                className="underline"
              >
                Reset link
              </Text>
            </Text>
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>
      <Modal.Root open={reset} onOpenChange={(o) => !busy && setReset(o)}>
        <Modal.Content>
          <Modal.Header
            title="Reset your calendar link?"
            description="The old link stops working, so any calendar using it stops updating. Subscribe again with the new one."
          />
          <Modal.Footer>
            <Button.Root
              variant="error"
              mode="lighter"
              size="large"
              block
              disabled={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  onChange(await resetCalendarLink());
                  toast.success("New link made", {
                    description: "Subscribe again with it.",
                  });
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setBusy(false);
                  setReset(false);
                }
              }}
            >
              {busy ? "Resetting…" : "Reset link"}
            </Button.Root>
            <Modal.Close>
              <Button.Root variant="neutral" mode="stroke" size="large" block>
                Keep it
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}

const THEMES: {
  id: ThemeChoice;
  label: string;
  icon: "smartphone-line" | "sun-line" | "moon-line";
}[] = [
  { id: "system", label: "Auto", icon: "smartphone-line" },
  { id: "light", label: "Light", icon: "sun-line" },
  { id: "dark", label: "Dark", icon: "moon-line" },
];

/** Light, dark, or match the phone (the web's ThemePicker). */
function ThemePicker() {
  const [choice, setChoice] = useState<ThemeChoice>("system");
  useEffect(() => {
    getThemeChoice().then(setChoice);
  }, []);
  return (
    <SegmentedControl.Root
      value={choice}
      onValueChange={(v) => {
        const t = v as ThemeChoice;
        setChoice(t);
        setThemeChoice(t);
      }}
    >
      <SegmentedControl.List accessibilityLabel="Appearance">
        {THEMES.map((t) => (
          <SegmentedControl.Trigger key={t.id} value={t.id}>
            <SegmentedControl.Icon name={t.icon} />
            {t.label}
          </SegmentedControl.Trigger>
        ))}
      </SegmentedControl.List>
    </SegmentedControl.Root>
  );
}

/** The web's DeleteAccount: a ghost red button and a sheet that says what goes. */
function DeleteAccount({ onDeleted }: { onDeleted: () => Promise<void> }) {
  const [deleting, setDeleting] = useState(false);
  const [open, setOpen] = useState(false);
  async function remove() {
    setDeleting(true);
    try {
      await deleteAccount();
      await onDeleted();
      toast.success("Your account's deleted");
      router.replace("/");
    } catch (e) {
      toast.error("Couldn't delete it", { description: (e as Error).message });
      setDeleting(false);
    }
  }
  return (
    <>
      <Group>
        <Row
          icon="delete-bin-line"
          label="Delete my account"
          tone="error"
          onPress={() => setOpen(true)}
        />
      </Group>
      <Modal.Root open={open} onOpenChange={(o) => !deleting && setOpen(o)}>
        <Modal.Content>
          <Modal.Header
            title="Delete your account?"
            description="Your name, payment details and sign-in are gone for good. On plans you were in, you'll show as a former member so shared bills still add up."
          />
          <Modal.Footer>
            <Button.Root
              variant="error"
              size="large"
              block
              disabled={deleting}
              onPress={remove}
            >
              {deleting ? "Deleting…" : "Delete my account"}
            </Button.Root>
            <Modal.Close>
              <Button.Root variant="neutral" mode="stroke" size="large" block>
                Keep it
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}
