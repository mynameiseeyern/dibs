import { reasonLabel } from "./report-reasons";
import type { ReportKind } from "./moderation";

/**
 * What people are told after a report is decided (EU Digital Services Act Arts 16(5) and 17).
 * The person whose post came down gets a statement of reasons: what was done, why, that a person
 * (not a machine) decided it, which rule it broke, and how to push back. The person who reported
 * it hears what happened. Both go to their Updates inbox; guests have no inbox, so they aren't told.
 */

/** The note on the report a block files by itself. The blocker didn't ask to hear back about it. */
export const BLOCK_NOTE = "Blocked by someone on the plan";

export type ReportOutcome = "removed" | "removed_and_banned" | "dismissed";

const THING: Record<ReportKind, string> = {
  message: "message",
  photo: "photo",
  plan: "plan",
  member: "account",
};

const WHAT_HAPPENED: Record<ReportKind, string> = {
  message: "We took down a message you posted",
  photo: "We took down a photo you added",
  plan: "We called off a plan you made",
  member: "We looked at a report about you",
};

export interface Notice {
  title: string;
  body: string;
}

/** For the person whose post (or account) was acted on. Null when nothing was done to them. */
export function removalNotice(r: { kind: ReportKind; reason: string; snapshot?: string | null }, outcome: ReportOutcome, planTitle?: string | null): Notice | null {
  if (outcome === "dismissed") return null;
  const thing = THING[r.kind];
  const where = planTitle ? ` in “${planTitle}”` : "";
  const quote = r.snapshot && r.kind === "message" ? `\n\nIt said: “${r.snapshot.slice(0, 200)}”` : "";
  const banned = outcome === "removed_and_banned";
  const lines = [
    r.kind === "member" ? `${WHAT_HAPPENED.member}${where}.` : `${WHAT_HAPPENED[r.kind]}${where}.${quote}`,
    `Why: someone reported it as “${reasonLabel(r.reason)}”, and a person on our team checked it against our terms (dibby.social/terms#rules) and agreed. It wasn't an automatic decision.`,
    banned ? "Because of how serious it was, your account can no longer use the app." : `Only this ${thing} was affected. Your account's fine.`,
    "Think we got it wrong? Reply here and someone will look at it again. If you're in the EU you can also go to a certified out-of-court dispute body, or a court.",
  ];
  return { title: banned ? "Your account's been removed" : `We took down your ${thing}`, body: lines.join("\n\n") };
}

/** For the person who reported it. */
export function reporterNotice(r: { kind: ReportKind; reason: string }, outcome: ReportOutcome, planTitle?: string | null): Notice {
  const thing = THING[r.kind];
  const where = planTitle ? ` in “${planTitle}”` : "";
  const said = `Thanks for reporting the ${thing}${where} as “${reasonLabel(r.reason)}”.`;
  const body =
    outcome === "dismissed"
      ? `${said} A person on our team checked it against our terms and didn't find it broke them, so it's staying up. You can still block them so you don't see their posts. Reply here if there's more we should know.`
      : `${said} A person on our team checked it and it broke our terms, so we've ${outcome === "removed_and_banned" ? "taken it down and removed their account" : "taken it down"}.`;
  return { title: outcome === "dismissed" ? "About your report" : "We acted on your report", body };
}

/** Accounts only: `u:<id>` keys. Guests (`g:`) and former members get nothing. */
export function accountId(personKey: string | null | undefined): string | null {
  return personKey?.startsWith("u:") ? personKey.slice(2) : null;
}
