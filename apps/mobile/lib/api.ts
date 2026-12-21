import Constants from "expo-constants";
import type { AccountInfo, AskDibbyAnswer, AskDibbyKind, AskDibbyMenu, AuthSession, JoinResponse, Me, MyPlans, NewPlanRequest, NewPlanResponse, PlaceHit, PlaceInfo, PlanDetail, PlanSummary } from "@dibs/shared/api";

/** The web app is the backend: the phone never talks to the database directly. */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? Constants.expoConfig?.extra?.apiUrl ?? "https://dibby.social";

/** An error from the API, with copy that's fine to show (`{ error }` from /api/v1). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Which answer it's about ("title", "first"…), so the form can go back to that question. */
    readonly field?: string
  ) {
    super(message);
  }
}

/** Set by `lib/session.tsx`: hands back a fresh access token, or null when signed out. */
let tokenSource: () => Promise<string | null> = async () => null;
export function setTokenSource(fn: () => Promise<string | null>) {
  tokenSource = fn;
}

/** Set by `lib/session.tsx`: the guest pass on this phone, if there is one. */
let guestSource: () => string | null = () => null;
export function setGuestSource(fn: () => string | null) {
  guestSource = fn;
}

/** Called when the API says the session's gone, so the app can drop back to sign-in. */
let onSignedOut: () => void = () => {};
export function setSignedOutHandler(fn: () => void) {
  onSignedOut = fn;
}

type Opts = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; auth?: boolean };

export async function call<T>(path: string, { method = "GET", body, auth = true }: Opts = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  // FormData (an upload) sets its own multipart Content-Type.
  const form = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  let sentToken = false;
  if (auth) {
    const token = await tokenSource();
    if (token) headers.Authorization = `Bearer ${token}`;
    sentToken = Boolean(token);
    const guest = guestSource();
    if (guest) headers["X-Dibby-Guest"] = guest;
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body) });
  } catch {
    throw new ApiError("Can't reach the internet. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && sentToken) onSignedOut();
    const field = data && typeof data.field === "string" ? data.field : undefined;
    throw new ApiError((data && typeof data.error === "string" && data.error) || `Something went wrong (${res.status}).`, res.status, field);
  }
  return data as T;
}

/**
 * Sends a form with a photo from the phone in it. Expo's `fetch` (the app's global one) can't send
 * React Native's `{ uri, name, type }` file parts: it throws before anything leaves the phone, which
 * read as "Can't reach the internet". XMLHttpRequest goes through React Native's own networking,
 * which streams the file from its uri.
 */
export async function upload<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = await tokenSource();
  if (token) headers.Authorization = `Bearer ${token}`;
  const guest = guestSource();
  if (guest) headers["X-Dibby-Guest"] = guest;
  const res = await new Promise<{ status: number; text: string } | null>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}${path}`);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    // Reading a receipt can take the server up to a minute, plus the upload itself.
    xhr.timeout = 120_000;
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => resolve(null);
    xhr.ontimeout = () => resolve(null);
    xhr.send(form);
  });
  if (!res) throw new ApiError("Can't reach the internet. Check your connection and try again.", 0);
  let data: { error?: unknown; field?: unknown } | null = null;
  try {
    data = JSON.parse(res.text);
  } catch {}
  if (res.status < 200 || res.status >= 300) {
    if (res.status === 401 && token) onSignedOut();
    // Vercel turns away anything over 4.5 MB before it reaches us, with a plain-text 413.
    if (res.status === 413) throw new ApiError("That photo's too big to send. Try a closer shot, or pick a smaller one.", 413);
    const field = data && typeof data.field === "string" ? data.field : undefined;
    throw new ApiError((data && typeof data.error === "string" && data.error) || `Something went wrong (${res.status}).`, res.status, field);
  }
  return data as T;
}

/** The sign-in header, for an image that has to load as you (feedback screenshots). */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await tokenSource();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Public
export async function getPlan(slug: string): Promise<PlanSummary | null> {
  try {
    return await call<PlanSummary>(`/api/v1/plans/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

// Sign-in
export const sendCode = (email: string) => call<{ sent: string }>("/api/v1/auth/code", { method: "POST", body: { email }, auth: false });
export const verifyCode = (email: string, code: string) => call<AuthSession>("/api/v1/auth/verify", { method: "POST", body: { email, code }, auth: false });
export const verifyLink = (token_hash: string) => call<AuthSession>("/api/v1/auth/verify", { method: "POST", body: { token_hash }, auth: false });
export const refresh = (refresh_token: string) => call<AuthSession>("/api/v1/auth/refresh", { method: "POST", body: { refresh_token }, auth: false });

// Account
export const getMe = () => call<Me>("/api/v1/me");
/** How people pay you back, on your account. Empty `value` clears it. */
export const savePay = (method: string, value: string) => call<{ pay: { method: string; value: string } | null }>("/api/v1/me/pay", { method: "PUT", body: { method, value } });
export const saveName = (first: string, last: string) => call<Me>("/api/v1/me", { method: "PUT", body: { first, last } });
export type ReportBody = { kind: "plan" | "message" | "member" | "photo"; target_id?: string; reason: string; note?: string; block?: boolean };
export const reportContent = (slug: string, body: ReportBody) => call<{ reported: true }>(`/api/v1/plans/${encodeURIComponent(slug)}/report`, { method: "POST", body });
export const deleteAccount = () => call<{ deleted: true }>("/api/v1/me", { method: "DELETE" });
export const getMyPlans = () => call<MyPlans>("/api/v1/me/plans");

// Making a plan: no account needed
export const createPlan = (plan: NewPlanRequest) => call<NewPlanResponse>("/api/v1/plans", { method: "POST", body: plan });

// A plan, as the person on this phone sees it, and taking part in it.
const plan = (slug: string, path = "") => `/api/v1/plans/${encodeURIComponent(slug)}${path}`;
export const getPlanDetail = (slug: string) => call<PlanDetail>(plan(slug, "/view"));
export const joinPlan = (slug: string, rsvp: "in" | "maybe", name?: { first: string; last: string }) =>
  call<JoinResponse & { detail: PlanDetail }>(plan(slug, "/join"), { method: "POST", body: { rsvp, ...name } });
export const setRsvp = (slug: string, rsvp: "in" | "maybe" | "out") => call<PlanDetail>(plan(slug, "/rsvp"), { method: "POST", body: { rsvp } });
export const castVote = (slug: string, optionId: string) => call<PlanDetail>(plan(slug, "/vote"), { method: "POST", body: { option_id: optionId } });
export const addPlace = (slug: string, name: string, address: string) => call<PlanDetail>(plan(slug, "/options"), { method: "POST", body: { name, address } });
/** A business picked from the place search (the server checks it with Google). */
export const addMapPlace = (slug: string, placeId: string) => call<PlanDetail>(plan(slug, "/options"), { method: "POST", body: { place_id: placeId } });
/** A host closes the vote now and locks in the leader. */
export const lockPlan = (slug: string) => call<PlanDetail>(plan(slug, "/lock"), { method: "POST" });
/** The organiser makes someone a co-host, takes it back, or hands the plan over (`leaving`: and can't go themselves). */
export const setHost = (slug: string, memberId: string, to: "cohost" | "guest" | "organiser", leaving = false) =>
  call<PlanDetail>(plan(slug, "/host"), { method: "POST", body: { member_id: memberId, to, leaving } });
/** The organiser answers for someone else on the plan. */
export const setMemberRsvp = (slug: string, memberId: string, rsvp: "in" | "maybe" | "out") =>
  call<PlanDetail>(plan(slug, `/members/${encodeURIComponent(memberId)}/rsvp`), { method: "POST", body: { rsvp } });
/** The organiser takes someone off the plan (not a ban). */
export const removeMember = (slug: string, memberId: string) => call<PlanDetail>(plan(slug, `/members/${encodeURIComponent(memberId)}/remove`), { method: "POST", body: {} });
/** "Which day works?": tick a day you're free, or (hosts) add one, take one off, or go with one. */
export const whenWorks = (slug: string, body: { action: "free" | "remove"; id: string } | { action: "add"; day: string } | { action: "go"; id: string; time?: string | null }) =>
  call<PlanDetail>(plan(slug, "/when"), { method: "POST", body });

// Places: the web's map picker and place cards, through the server (the Google key stays there).
let pass: { value: string; at: number } | null = null;
/** Someone with no account or guest pass yet (making a first plan) searches with a short-lived pass. */
async function placesPass(): Promise<string> {
  if (pass && Date.now() - pass.at < 10 * 60_000) return pass.value;
  const { pass: value } = await call<{ pass: string }>("/api/v1/places/pass", { auth: false });
  pass = { value, at: Date.now() };
  return value;
}
const placesQuery = async (params: Record<string, string>) => {
  const p = new URLSearchParams(params);
  if (!guestSource() && !(await tokenSource())) p.set("pass", await placesPass());
  return p.toString();
};
/** Near the plan's area when it has one, else near you (`coords`, rounded), else the city the server sees the request from. A place named in `q` ("ramen in Tokyo") wins. */
export async function searchPlaces(q: string, near?: { area?: string | null; coords?: { lat: number; lng: number } | null }): Promise<PlaceHit[]> {
  const where: Record<string, string> = near?.area ? { area: near.area } : near?.coords ? { lat: String(near.coords.lat), lng: String(near.coords.lng) } : {};
  const res = await call<{ places: PlaceHit[] }>(`/api/v1/places?${await placesQuery({ q, ...where })}`);
  return res.places;
}
export async function getPlaceInfo(placeId: string, full = false): Promise<PlaceInfo> {
  return call<PlaceInfo>(`/api/v1/places/${encodeURIComponent(placeId)}?${await placesQuery({})}${full ? "&full=1" : ""}`);
}
/** `aiConsent`: they said OK to an @dibby message going to the AI (the server refuses one without it). */
export const sendMessage = (slug: string, body: string, aiConsent = false, near: { lat: number; lng: number } | null = null) =>
  call<PlanDetail>(plan(slug, "/messages"), { method: "POST", body: { body, ...(aiConsent ? { ai_consent: true } : {}), ...(near ? { near } : {}) } });
/** Answer Dibby's confirm card (make or skip the plan it drafted), or undo the places it added. */
export const dibbyAction = (slug: string, messageId: string, action: "make" | "skip" | "undo") =>
  call<PlanDetail>(plan(slug, `/dibby/${encodeURIComponent(messageId)}`), { method: "POST", body: { action } });

/** Ask Dibby (P-ARV-8): what the ask screen offers for this plan. */
/** `?v=2`: this build can show the requests added in ARV-166. */
export const getAskMenu = (slug: string) => call<AskDibbyMenu>(plan(slug, "/ask?v=2"));
/** One request to Dibby. Nothing's posted; the answer comes back for the screen. */
export const askDibby = (
  slug: string,
  body: { kind: AskDibbyKind; text?: string; refines?: AskDibbyAnswer["refines"]; skip?: string[]; area?: string; near?: { lat: number; lng: number } | null }
) => call<AskDibbyAnswer>(plan(slug, "/ask"), { method: "POST", body: { ...body, near: body.near ?? undefined, ai_consent: true } });
/** Take the answer's action: the only time asking Dibby changes the plan. */
export const askDibbyAct = (
  slug: string,
  body: { action: "add_spots"; place_ids: string[] } | { action: "lock" | "vote"; option_id: string } | { action: "day"; day_source: "times" | "range"; day_ref: string } | { action: "nudge" }
) =>
  call<PlanDetail>(plan(slug, "/ask/act"), { method: "POST", body });

/** "https://dibby.social/p/k7m2qx9a", "dibby.social/p/k7m2qx9a" or just "k7m2qx9a". */
export function slugFrom(input: string): string | null {
  const s = input.trim();
  const m = s.match(/\/p\/([a-z0-9]{4,32})/i) ?? s.match(/^([a-z0-9]{4,32})$/i);
  return m ? m[1].toLowerCase() : null;
}

/** The bell on the chat: mute or unmute Dibby's nudges for you on this plan. */
export const toggleDibbyMute = (slug: string) => call<PlanDetail>(plan(slug, "/mute"), { method: "POST" });

/** Add or take back a reaction (👍 ❤️ 😂 🎉) on a chat message. */
export const reactTo = (slug: string, messageId: string, emoji: string) =>
  call<PlanDetail>(plan(slug, `/messages/${encodeURIComponent(messageId)}/react`), { method: "POST", body: { emoji } });

/** What the web's /account shows, for whoever's on this phone. */
export const getAccount = () => call<AccountInfo>("/api/v1/me/account");
/** Beta update emails on or off. */
export const setBetaUpdates = (on: boolean) => call<AccountInfo>("/api/v1/me/account", { method: "PUT", body: { beta_updates: on } });
/** A new calendar subscription link; the old one stops working. */
export const resetCalendarLink = () => call<AccountInfo>("/api/v1/me/calendar", { method: "POST" });

// Edit plan (hosts): the same changes as the web's Edit, one at a time.
export const getPlanEdit = (slug: string) => call<import("@dibs/shared/api").PlanEditState>(`/api/v1/plans/${encodeURIComponent(slug)}/edit`);
/** The organiser deletes a plan for good, while it's theirs alone with no bills (`PlanDetail.can_delete`). */
export const deletePlan = (slug: string) => call<{ deleted: true }>(`/api/v1/plans/${encodeURIComponent(slug)}`, { method: "DELETE" });
export const editPlan = (slug: string, change: import("@dibs/shared/api").PlanEditRequest) =>
  call<import("@dibs/shared/api").PlanEditResult>(`/api/v1/plans/${encodeURIComponent(slug)}/edit`, { method: "POST", body: change });
