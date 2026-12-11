// Pieces for Updates (P-ARV-4): the status chip, update posts as simple markdown,
// and a screenshot that loads as you.

import { useEffect, useState, type ReactNode } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { needsStoreUpdate, STATUS_LABEL, updateImage, type FeedbackStatus, type InboxUpdate } from "@dibs/shared/inbox";
import * as Badge from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import * as LinkButton from "@/components/ui/link-button";
import { API_URL, authHeaders } from "@/lib/api";
import { shotUrl } from "@/lib/inbox";
import { installedVersion, openStore } from "@/lib/whats-new";
import { cn } from "@/utils/cn";

const STATUS_COLOUR: Record<FeedbackStatus, "faded" | "information" | "feature" | "success"> = {
  received: "faded",
  looking: "information",
  planned: "feature",
  fixed: "success",
  closed: "faded",
};

export function StatusChip({ status }: { status: FeedbackStatus }) {
  return (
    <Badge.Root size="medium" variant="lighter" color={STATUS_COLOUR[status]}>
      {STATUS_LABEL[status]}
    </Badge.Root>
  );
}

/** "9 Dec", "Today", "Yesterday": Sydney days. */
export function dayStamp(iso: string, now = new Date()): string {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);
  const d = new Date(iso);
  if (day(d) === day(now)) return "Today";
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" }).format(d);
}

// ---------- Markdown, the small subset release notes use ----------

/** **bold** and [links](https://…) inside a line. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) {
      out.push(
        <Text key={`${key}b${i++}`} className="font-semibold text-text-strong-950">
          {m[1]}
        </Text>,
      );
    } else {
      const url = m[3]!;
      out.push(
        <Text key={`${key}a${i++}`} accessibilityRole="link" className="text-primary-dark underline" onPress={() => Linking.openURL(url)}>
          {m[2]}
        </Text>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** A picture or clip in an update (`updateImage`), full width at its own shape. GIFs play. */
function UpdateImage({ url, alt }: { url: string; alt: string }) {
  const [ratio, setRatio] = useState(4 / 5);
  return (
    <Image
      source={{ uri: url }}
      accessible={Boolean(alt)}
      accessibilityLabel={alt || undefined}
      contentFit="cover"
      transition={150}
      onLoad={(e) => e.source.width && e.source.height && setRatio(e.source.width / e.source.height)}
      style={{ width: "100%", aspectRatio: ratio, borderRadius: 16 }}
      className="bg-bg-soft-200"
    />
  );
}

/** Headings, paragraphs, bullet and numbered lists, bold, links, and pictures from our own site. */
export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  return (
    <View className="gap-3">
      {blocks.map((block, b) => {
        const all = block.split("\n").filter((l) => l.trim());
        const pic = all.length === 1 ? updateImage(all[0]!) : null;
        if (pic) return <UpdateImage key={b} url={pic.url} alt={pic.alt} />;
        const lines = all.filter((l) => !/^!\[/.test(l.trim()));
        if (!lines.length) return null;
        const heading = lines[0]!.match(/^(#{1,3})\s+(.*)$/);
        if (heading && lines.length === 1) {
          return (
            <Text key={b} accessibilityRole="header" className={heading[1]!.length === 1 ? "text-title-h5 text-text-strong-950" : "text-label-lg text-text-strong-950"}>
              {inline(heading[2]!, `h${b}`)}
            </Text>
          );
        }
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
          return (
            <View key={b} className="gap-1.5">
              {lines.map((l, i) => {
                const num = l.match(/^\s*(\d+)\.\s+/);
                return (
                  <View key={i} className="flex-row gap-2">
                    <Text className="text-paragraph-md text-text-sub-600">{num ? `${num[1]}.` : "•"}</Text>
                    <Text className="flex-1 text-paragraph-md text-text-sub-600">{inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ""), `l${b}-${i}`)}</Text>
                  </View>
                );
              })}
            </View>
          );
        }
        return (
          <Text key={b} className="text-paragraph-md text-text-sub-600">
            {inline(lines.join(" "), `p${b}`)}
          </Text>
        );
      })}
    </View>
  );
}

/** An update from the team, as a card: date, title, the note (folded when it's long), Reply. */
export function UpdateCard({ update, onReply, startOpen = false, children }: { update: InboxUpdate; onReply?: () => void; startOpen?: boolean; children?: ReactNode }) {
  const long = update.markdown.length > 420;
  const behind = needsStoreUpdate(installedVersion(), update.min_app_version);
  const [open, setOpen] = useState(startOpen || !long);
  return (
    <View className={cn("gap-3 rounded-lg border bg-bg-white-0 p-4", update.unread ? "border-primary-base" : "border-stroke-soft-200")}>
      <View className="flex-row items-center gap-2">
        {update.unread ? <View className="size-2 rounded-full bg-primary-base" accessibilityLabel="New" /> : null}
        <Text className="text-label-xs uppercase text-text-soft-400">
          {dayStamp(update.posted_at)}
          {update.version ? ` · Version ${update.version}` : ""}
        </Text>
      </View>
      <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
        {update.title}
      </Text>
      <View style={open ? undefined : { maxHeight: 180, overflow: "hidden" }}>
        <Markdown source={update.markdown} />
      </View>
      <View className="flex-row items-center gap-4">
        {long ? (
          <LinkButton.Root variant="primary" onPress={() => setOpen(!open)}>
            {open ? "Show less" : "Read more"}
          </LinkButton.Root>
        ) : null}
        {onReply ? (
          <LinkButton.Root variant="gray" onPress={onReply}>
            <LinkButton.Icon name="reply-line" />
            Reply
          </LinkButton.Root>
        ) : null}
        {behind ? (
          <LinkButton.Root variant="primary" onPress={openStore}>
            <LinkButton.Icon name="app-store-line" />
            Update to {update.min_app_version}
          </LinkButton.Root>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A screenshot from the person's own feedback. It loads with their sign-in, so only they can see it. */
export function Shot({ path, size = 96, onPress }: { path: string; size?: number; onPress?: () => void }) {
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    authHeaders().then(setHeaders);
  }, []);
  return (
    <Pressable accessibilityRole="imagebutton" accessibilityLabel="Screenshot" onPress={onPress} disabled={!onPress} className="overflow-hidden rounded-md border border-stroke-soft-200 bg-bg-weak-50 active:opacity-80" style={{ width: size, height: size * 1.6 }}>
      {headers ? <Image source={{ uri: shotUrl(API_URL, path), headers }} contentFit="cover" style={{ width: "100%", height: "100%" }} accessibilityIgnoresInvertColors /> : null}
    </Pressable>
  );
}

/** A picked screenshot that hasn't been sent yet, with a way to take it off. */
export function PickedShot({ uri, onRemove }: { uri: string; onRemove: () => void }) {
  return (
    <View className="overflow-hidden rounded-md border border-stroke-soft-200" style={{ width: 72, height: 116 }}>
      <Image source={{ uri }} contentFit="cover" style={{ width: "100%", height: "100%" }} accessibilityIgnoresInvertColors />
      <Pressable accessibilityRole="button" accessibilityLabel="Take this screenshot off" hitSlop={8} onPress={onRemove} className="absolute right-1 top-1 size-6 items-center justify-center rounded-full bg-bg-strong-950 active:opacity-70">
        <Icon name="close-line" className="text-[14px] leading-[14px] text-text-white-0" />
      </Pressable>
    </View>
  );
}
