# Dibby for iOS and Android

One Expo app (Expo Router, SDK 58) that builds both the iOS and the Android app.

## Run it

```bash
pnpm install          # from the repo root
pnpm mobile           # starts Expo; scan the QR code with Expo Go on your phone
```

It talks to `https://dibby.social` by default. To point it at your laptop instead:

```bash
EXPO_PUBLIC_API_URL=http://<your-laptop-ip>:3000 pnpm mobile
```

## Signing in

The phone signs in with the same email as the web, using its 6-digit code instead of the link:
`POST /api/v1/auth/code` emails it, `POST /api/v1/auth/verify` swaps it for a session, and
`lib/session.tsx` keeps that in the keychain (`expo-secure-store`) and refreshes it. Every other
call sends `Authorization: Bearer …`, checked by `apps/web/lib/api-auth.ts`. In demo mode (no
Supabase) any 6 digits sign in.

The code only arrives once Supabase has the current templates: paste `supabase/templates/magic-link.html`
and `confirm-signup.html` into Supabase > Authentication > Emails after changing them.

Delete account is in the app (Apple requires it): `DELETE /api/v1/me`, the same as the web's.

## Making a plan (no account needed)

The web's form (`apps/web/app/new/PlanFlow.tsx`) as hopscotch: `app/new.tsx`. One question a chalk
square (what, when, where, then your name if we don't know it). Dibby hops a square per answer,
reads the next question out (it's the heading, coming in word by word) and rests there.

- `components/dibby/hello.tsx`: tapping Make plans on the welcome screen dims it, Dibby climbs out
  from behind the button, waves, then hops onto the first square. Skip, top right.
- `components/dibby/hopscotch.tsx`: Dibby's three phases per square, hop → talk → rest. Each plays a
  Runway clip when there is one (`CLIPS`: transparent animated WebP in `assets/dibby`) and a code
  stand-in until then. The hello moment's clip goes in `HELLO_CLIP`.
- Reduce Motion or a screen reader: no hello, no hops, no waiting. The question is a real heading
  and focus moves to it on each square.
- Sent to `POST /api/v1/plans` (`apps/web/lib/api-create-plan.ts`, same rules as the web's
  `createPlan`: change both). The first plan gives the phone a guest pass, kept in the keychain and
  sent as `X-Dibby-Guest`; signing in later moves its plans onto the account and drops the pass.

## Taking part in a plan

`app/p/[slug]/index.tsx` (join, RSVP, vote, add a place, who's going) and `app/p/[slug]/chat.tsx`.
`lib/use-plan.ts` loads `GET /api/v1/plans/:slug/view` and refreshes every 8 seconds while open;
every action sends the fresh plan back.

The app's endpoints don't copy the rules: they run the web's own actions
(`apps/web/app/p/[slug]/actions.ts`) inside `asViewer` (`apps/web/lib/api-viewer.ts`), which makes
`whoIsHere` answer with the app's sign-in or guest pass instead of cookies. So capacity, the
waitlist, vote limits and who can vote or chat change in one place for both.

- Join: first name only (last optional), I'm in or Maybe. No pass yet: the join hands one back.
- Maybes, the waitlist and people who haven't replied read along; can't go sees no votes or chat.
- Chat: guests read; posting needs an account (add your email, one code). Tag @dibby for ideas.
- Places are typed in for now (name + optional address); the map picker comes later.

## How it fits with the web app

- **The web app is the backend.** The phone calls `apps/web/app/api/v1/*` and never talks to Supabase directly, so every rule in the root `CLAUDE.md` (who sees addresses, balances, PayID) is enforced in one place.
- **Shapes are shared.** What each endpoint returns is typed in `packages/shared/src/api.ts`. Add fields; don't rename or remove them, because older app versions stay on people's phones for weeks. A breaking change means a new `/api/v2` route.
- **Same design system.** Styling is Tailwind through NativeWind, with a theme `pnpm tokens` generates from `packages/ui/tokens.json` next to the web one, so classes mean the same thing in both apps: `bg-bg-white-0 text-text-strong-950 text-label-md rounded-lg`. Light and dark are CSS variables set at the root (`lib/theme.tsx`).
- **Same components.** `components/ui` has the AlignUI components the web uses, ported to React Native with the same names and props (`<Button.Root variant="dibs" size="large">`). `components/dibby` has the Dibby-only ones (card, plan card, vote option, chat bubble, bill split). Open `/ui` in the dev app to see them all, in both themes.
- **Plan links use the same path** (`/p/:slug`), so a dibby.social link can open the app once universal links are live.

## Shipping a change

| What changed | Web | Phones |
| --- | --- | --- |
| API or database | Live on deploy, for both | Live on deploy, for both |
| Screens, copy, logic in JS | Vercel deploy | EAS Update (over the air, no store review) |
| A new native module or permission | — | New build through EAS, then App Store and Play review |

## Still to set up

1. First builds: see Building and shipping below.
2. Universal links: `apps/web` serves `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` (`lib/app-links.ts`). Set `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` on Vercel once the first builds are signed, and add the Play app signing fingerprint after the first Play upload.
3. Sign-in on the phone (Supabase auth, token sent to the API), then joining, RSVP and voting endpoints.

## Building and shipping

Builds run in the cloud on EAS, so no Xcode or Android Studio needed. From `apps/mobile`:

| Profile | What it makes | Command |
| --- | --- | --- |
| `preview` | An install link for your own phones (Android APK, iOS ad hoc) | `npx eas-cli build --profile preview --platform all` |
| `production` | Store builds (iOS `.ipa`, Android `.aab`), build number bumped automatically | `npx eas-cli build --profile production --platform all` |
| — | Send the latest production build to TestFlight / Play internal testing | `npx eas-cli submit --platform ios` (or `android`) |
| `production` | iOS build on GitHub's Mac runner, straight to TestFlight (no Expo queue, free while the repo is public) | Actions → "Build iOS for TestFlight" → Run workflow |
| `production` | Android `.aab` on GitHub's Linux runner (no Expo queue), kept as a run artifact; tick "Send to Play" once the first upload is done | Actions → "Build Android for Play" → Run workflow |
| — | Push a JS-only change to installed apps, no review | `npx eas-cli update --channel production` |

The first Android upload has to be done by hand in Play Console (download the `.aab` from the EAS build page); `eas submit` works after that.

## Store submission

**App Review sign-in.** Set `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE` (6 digits) on Vercel, sign that account in once, and give both to Apple in App Review Information. It signs in without an email. Use a throwaway account with no real data.

**Before submitting:** run `supabase/migrations/0030_moderation.sql`; set `RESEND_API_KEY`, `EMAIL_FROM` and `METRICS_EMAILS` on Vercel so reports reach you and `/admin/reports` opens.

**Google Play:** new personal accounts need a closed test with 12 testers opted in for 14 days in a row, then "Apply for production".

## Writing UI

- Use a component from `components/ui` or `components/dibby` before building a control. Strings go inside a component or `<Text>`; a bare string in a `View` crashes.
- Type: `text-title-h3`, `text-label-md`, `text-paragraph-sm`, `text-number-md`. Each picks its exact font face, because Android can't choose a weight of a custom font. For a one-off, use `font-sans-semibold`, `font-display`, `font-mono` rather than `font-semibold`.
- A colour as a value (icons in third-party components, spinners, the nav bar): `useColour("primary-base")`. Shadows: `style={useShadow("sm")}`; React Native's `boxShadow` takes the web's syntax.
- Icons: `<Icon name="calendar-line" className="text-text-sub-600" />`, the same Remix Icon font as the web. `pnpm --filter @dibs/mobile icons` refreshes the name list after a remixicon upgrade.
- The web preview (`npx expo start --web`) is handy for checking layout, but some things only show on a phone: haptics, native pickers, the keyboard.
- Not ported, because the web app doesn't use them: steppers (dot, horizontal, vertical), table, pagination, breadcrumb, command menu, file upload, colour picker, kbd, notification, social and fancy buttons, rating icons, status badge, button group, vertical tab menu, compact avatar group. Port one from `apps/web/components/ui` the same way when a screen needs it.

## Push notifications

The server sends them (`apps/web/lib/push.ts`): `withPush` in `apps/web/lib/store/index.ts` wraps
`addMessage` and `addMember`, so anything that lands in a plan's chat (people, Dibby's nudges,
"A spot opened up", "Ee picked the place", "called off") pushes to everyone who can see the chat
except its author, and someone joining tells the hosts. Can't go gets nothing; muted Dibby
nudges stay muted. Tapping one opens the plan or its chat.

The app (`lib/push.ts`) never asks on first launch: `PushAsk` shows on "It's on" and on your
plans list, and "Not now" is remembered. Once allowed, the phone registers its token
(`POST /api/v1/push`) whenever who's signed in changes; signing out removes it.

Setup, once:
1. Apply `supabase/migrations/0028_push_tokens.sql`.
2. iOS: `npx eas-cli credentials -p ios` and let EAS make a push key (or say yes when `eas build` asks).
3. Android: the Firebase project is `dibby-2f7aa` (Android app `social.dibby.app`; Analytics and
   Gemini off). Its `google-services.json` is committed here and set as `android.googleServicesFile`;
   it isn't a secret, it ships inside every APK. Upload the FCM V1 service account key with
   `npx eas-cli credentials -p android` (Push Notifications). That key is a secret: never commit it.
4. Pushes need a development build; Expo Go on Android can't receive them.

## OTA updates for older versions

An OTA update only reaches the exact app version it's published for. `ota-versions.json` lists older versions that should get every update too (today 1.4.0, the App Store one). The publish workflow skips a version if the native code has changed since its build, and says so. Take a version out once hardly anyone's on it; add one with `node scripts/ota-versions.mjs --hash`, run at the commit it was built from.
