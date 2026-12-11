import { renderEmail, type Sender } from "./layout";
import { markdownToEmailHtml, markdownToText } from "./markdown";

export interface ReleaseNote {
  /** The file name without .md, e.g. 2026-10-23-roulette. Used to never send the same note twice. */
  id: string;
  subject: string;
  preheader: string;
  date: string;
  markdown: string;
  /** Header `email: false`: in the app's Updates only, never emailed (small fixes, the welcome). */
  email: boolean;
  /** Header `thread: false`: emailed to the beta list only, never posted in the app (beta-only news). */
  thread: boolean;
  /** Header `min_app_version: 1.1.0`: the App Store version the features need. The app's What's new says to update. */
  minAppVersion?: string;
  /** Header `version: 1.3.0`: the app version this note is about, shown on its card in Updates. */
  appVersion?: string;
  /** Header `features:` list: the app's What's new cards. Without it the app makes them from the ## sections. */
  features?: Feature[];
}

/** One What's new card, as written in the header. Checked again by `cleanFeatures` on the way out. */
export interface Feature {
  title: string;
  body: string;
  link?: string;
  art?: string;
  icon?: string;
}

/**
 * The `features:` list from a header, a small YAML subset:
 *
 *   features:
 *     - title: Which day works?
 *       body: Everyone ticks the days they're free.
 *       art: days
 */
function parseFeatures(id: string, header: string): Feature[] | undefined {
  const lines = header.split("\n");
  const start = lines.findIndex((l) => /^features:\s*$/.test(l));
  if (start < 0) return undefined;
  const out: Record<string, string>[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break; // the next top-level key
    const item = line.match(/^\s+-\s+(\w+):\s*(.*)$/);
    const field = line.match(/^\s+(\w+):\s*(.*)$/);
    const value = (v: string) => v.trim().replace(/^["']|["']$/g, "");
    if (item) out.push({ [item[1]!]: value(item[2]!) });
    else if (field && out.length) out[out.length - 1]![field[1]!] = value(field[2]!);
  }
  return out.map((f, i) => {
    if (!f.title || !f.body) throw new Error(`${id}: feature ${i + 1} needs a title and a body.`);
    return { title: f.title, body: f.body, ...(f.link ? { link: f.link } : {}), ...(f.art ? { art: f.art } : {}), ...(f.icon ? { icon: f.icon } : {}) };
  });
}

/**
 * A release note file is markdown with a small header:
 *
 *   ---
 *   subject: Spin for the bill, now with everyone watching
 *   preheader: Roulette plays live for the whole crew, plus calendar invites.
 *   date: 2026-10-23
 *   ---
 *
 * Optional: `email: false` (only in the app's Updates) or `thread: false` (only emailed),
 * `version: 1.3.0` (shown on the card), `min_app_version: 1.1.0` and a `features:` list for the app's What's new (see parseFeatures).
 */
export function parseReleaseNote(id: string, source: string): ReleaseNote {
  const m = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${id}: start the file with a --- header (subject, preheader, date).`);
  const meta = Object.fromEntries(
    m[1]!
      .split("\n")
      .map((line) => line.match(/^(\w+):\s*(.*)$/))
      .filter((x): x is RegExpMatchArray => !!x)
      .map((x) => [x[1]!, x[2]!.trim().replace(/^["']|["']$/g, "")]),
  );
  for (const key of ["subject", "preheader", "date"]) {
    if (!meta[key]) throw new Error(`${id}: the header needs a ${key}.`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date!)) throw new Error(`${id}: date should look like 2026-10-23.`);
  const email = meta.email !== "false";
  const thread = meta.thread !== "false";
  if (!email && !thread) throw new Error(`${id}: email and thread can't both be false, or it goes nowhere.`);
  const minAppVersion = meta.min_app_version || undefined;
  if (minAppVersion && !/^\d+(\.\d+){0,3}$/.test(minAppVersion)) throw new Error(`${id}: min_app_version should look like 1.1.0.`);
  const appVersion = meta.version || undefined;
  if (appVersion && !/^\d+(\.\d+){0,3}$/.test(appVersion)) throw new Error(`${id}: version should look like 1.3.0.`);
  const features = parseFeatures(id, m[1]!);
  return {
    id,
    subject: meta.subject!,
    preheader: meta.preheader!,
    date: meta.date!,
    markdown: m[2]!.trim(),
    email,
    thread,
    ...(minAppVersion ? { minAppVersion } : {}),
    ...(appVersion ? { appVersion } : {}),
    ...(features ? { features } : {}),
  };
}

const eyebrowDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

export function renderReleaseNote(note: ReleaseNote, sender: Sender, links: { unsubscribeUrl: string; settingsUrl: string }) {
  const html = renderEmail({
    sender,
    title: note.subject,
    preheader: note.preheader,
    eyebrow: `Beta update · ${eyebrowDate(note.date)}`,
    body: markdownToEmailHtml(note.markdown),
    footer: {
      reason: "You're getting this because you said yes to Dibby beta updates.",
      unsubscribeUrl: links.unsubscribeUrl,
      settingsUrl: links.settingsUrl,
    },
  });
  const text = [
    markdownToText(note.markdown),
    "",
    "—",
    "You're getting this because you said yes to Dibby beta updates.",
    `Unsubscribe: ${links.unsubscribeUrl}`,
    `${sender.name} · ${sender.contact}`,
    `Dibby is run by Ee Yern Ng, ABN 97 837 335 531${sender.postal ? `, ${sender.postal}` : ""}`,
  ].join("\n");
  return { html, text };
}
