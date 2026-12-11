# Instagram for @dibby.social

Posts are written and approved in **/admin/social**. A daily cron (`/api/cron/social`, 08:00 UTC, so about 7pm in Sydney in summer and 6pm in winter) does three things:

1. Drafts a post for every release that went out in the last three days (posted in the app or emailed, with Changelog ticked). The caption is written by Haiku from the note, and the image is a branded 1080×1350 card (`lib/social-card.tsx`). **Drafts never post on their own.** Check them, swap in a snippet video if you like, and approve them.
2. Refreshes the Instagram token weekly. Long-lived tokens last 60 days, and the fresh one is saved in `social_tokens`.
3. Publishes approved posts whose time has come, then deletes their files from the `social` bucket, because Instagram keeps its own copy.

Slots are Mon, Wed and Fri at 6pm Sydney time. A new draft gets the next free one, and you can change it.

Rules (caption length, 5 hashtags at most, what counts as a Reel or a carousel, slots) are in `packages/shared/src/social.ts`, with tests.

## Setup (once)

1. **Make @dibby.social a professional account**: in the Instagram app, go to Settings, then Account type and tools, and switch to Creator or Business. No Facebook Page is needed.
2. **Make a Meta app**: at developers.facebook.com, create an app with the use case *Manage messaging and content on Instagram*.
3. **Connect the account**: in the app, go to Instagram, then *API setup with Instagram business login*, and add @dibby.social. Accept the tester invite in Instagram if it asks (Settings, then Website permissions or Apps and websites). Then **Generate token**. It needs `instagram_business_basic` and `instagram_business_content_publish`.
4. **Find the user id**: open `https://graph.instagram.com/v23.0/me?fields=user_id,username&access_token=TOKEN` and copy `user_id`.
5. **Set them on Vercel** (Production): `IG_USER_ID` and `IG_ACCESS_TOKEN`. The first run copies them into `social_tokens`, and from then on that table holds the token. `CRON_SECRET` is already set for the other crons.
6. **Run migration** `supabase/migrations/0044_social_posts.sql`. It makes the tables and the private `social` bucket.

The Meta app can stay in development mode, since only @dibby.social, which has a role on the app, uses it. If Meta asks for App Review later, the permission to request is `instagram_business_content_publish`.

If posting fails with a token error, generate a new token (step 3) and paste it into `social_tokens.access_token` in Supabase, or delete that row and update `IG_ACCESS_TOKEN` on Vercel.

## Storage

Supabase Free gives 1 GB of files, with 50 MB per file. Only posts that haven't gone out yet hold files, so the queue stays small. Export Reels at 1080p, which is usually 15–40 MB for 30–60 seconds. Photos must be JPEG.
