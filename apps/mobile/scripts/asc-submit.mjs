#!/usr/bin/env node
// Puts an iOS version up for App Store review through the App Store Connect API, with no browser
// (Apple won't let you add a version from a phone). Run by .github/workflows/submit-ios.yml.
//
//   node apps/mobile/scripts/asc-submit.mjs [--version 1.5.0] [--submit]
//
// 1. Finds Dibby (bundle ID social.dibby.app) and the version, making it if it isn't there yet
//    (released manually: you choose when it goes live after Apple approves).
// 2. Copies the description, promotional text and that version's What's new from
//    apps/mobile/store/app-store.json into every language on the version page.
// 3. Picks the newest processed build with that version number (from TestFlight) and attaches it.
// 4. Puts the review notes in, keeping the sign-in and contact details already there.
// 5. With --submit, sends it for review. Without it, stops after step 4 so you can check the page.
//
// Needs an App Store Connect API key (Users and Access → Integrations → App Store Connect API,
// role App Manager) in ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY (the .p8 file's text).
// The key is only used to sign a 20-minute token here; it's never printed.

import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://api.appstoreconnect.apple.com/v1";
const BUNDLE_ID = "social.dibby.app";
const here = dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const appJson = JSON.parse(readFileSync(join(here, "../app.json"), "utf8"));
const version = option("version") || appJson.expo.version;
const store = JSON.parse(readFileSync(join(here, "../store/app-store.json"), "utf8"));
const submit = flag("submit");

// ---------- the token ----------

const b64url = (b) => Buffer.from(b).toString("base64url");

/** An ES256 token for the App Store Connect API (valid 20 minutes, the most Apple allows). */
export function token({ keyId, issuerId, privateKey, now = Math.floor(Date.now() / 1000) }) {
  const head = b64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: issuerId, iat: now, exp: now + 20 * 60, aud: "appstoreconnect-v1" }));
  const key = createPrivateKey(privateKey.includes("BEGIN") ? privateKey : `-----BEGIN PRIVATE KEY-----\n${privateKey}\n-----END PRIVATE KEY-----`);
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64url(sig)}`;
}

// ---------- calls ----------

let jwt = "";

async function asc(method, path, body) {
  const res = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = (json.errors ?? []).map((e) => `${e.title}: ${e.detail ?? ""}`).join("; ") || res.statusText;
    throw new Error(`${method} ${path.replace(API, "")} → ${res.status} ${why}`);
  }
  return json;
}

const step = (s) => console.log(`\n▸ ${s}`);

export async function main() {
  const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY } = process.env;
  if (!ASC_KEY_ID || !ASC_ISSUER_ID || !ASC_PRIVATE_KEY) {
    throw new Error("Missing ASC_KEY_ID, ASC_ISSUER_ID or ASC_PRIVATE_KEY. See the top of this file for how to make the key.");
  }
  jwt = token({ keyId: ASC_KEY_ID, issuerId: ASC_ISSUER_ID, privateKey: ASC_PRIVATE_KEY.replace(/\\n/g, "\n") });

  const whatsNew = store.versions?.[version]?.whatsNew;
  if (!whatsNew) throw new Error(`No What's new for ${version} in apps/mobile/store/app-store.json (versions["${version}"].whatsNew).`);

  step(`Dibby ${version}`);
  const apps = await asc("GET", `/apps?filter[bundleId]=${BUNDLE_ID}&limit=1`);
  const app = apps.data[0];
  if (!app) throw new Error(`No app with bundle ID ${BUNDLE_ID} on this account.`);

  // The version page: this version if it's there, else make it.
  const found = await asc("GET", `/apps/${app.id}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${version}&limit=1`);
  let v = found.data[0];
  if (v) {
    console.log(`  Version page exists (${v.attributes.appStoreState}).`);
  } else {
    // Apple allows one open version at a time: if an older one's still being prepared, rename it.
    const open = await asc("GET", `/apps/${app.id}/appStoreVersions?filter[platform]=IOS&filter[appStoreState]=PREPARE_FOR_SUBMISSION,DEVELOPER_REJECTED,REJECTED,METADATA_REJECTED&limit=1`);
    if (open.data[0]) {
      v = (await asc("PATCH", `/appStoreVersions/${open.data[0].id}`, { data: { type: "appStoreVersions", id: open.data[0].id, attributes: { versionString: version } } })).data;
      console.log(`  Renamed the open version ${open.data[0].attributes.versionString} to ${version}.`);
    } else {
      v = (await asc("POST", "/appStoreVersions", {
        data: {
          type: "appStoreVersions",
          attributes: { platform: "IOS", versionString: version, releaseType: "MANUAL" },
          relationships: { app: { data: { type: "apps", id: app.id } } },
        },
      })).data;
      console.log("  Made the version page.");
    }
  }
  const editable = ["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"];
  if (!editable.includes(v.attributes.appStoreState)) {
    console.log(`  It's ${v.attributes.appStoreState}, so there's nothing to change. Done.`);
    return;
  }
  if (v.attributes.releaseType !== "MANUAL") {
    await asc("PATCH", `/appStoreVersions/${v.id}`, { data: { type: "appStoreVersions", id: v.id, attributes: { releaseType: "MANUAL" } } });
    console.log("  Set to release manually.");
  }

  step("Copy");
  const locs = await asc("GET", `/appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=50`);
  for (const l of locs.data) {
    await asc("PATCH", `/appStoreVersionLocalizations/${l.id}`, {
      data: {
        type: "appStoreVersionLocalizations",
        id: l.id,
        attributes: { description: store.description, promotionalText: store.promotionalText, whatsNew },
      },
    });
    console.log(`  ${l.attributes.locale}: description, promotional text and What's new.`);
  }

  step("Build");
  const builds = await asc(
    "GET",
    `/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${version}&filter[processingState]=VALID&filter[expired]=false&sort=-uploadedDate&limit=1`
  );
  const build = builds.data[0];
  if (!build) throw new Error(`No processed ${version} build yet. Run "Build iOS for TestFlight", wait for TestFlight to finish processing, then try again.`);
  await asc("PATCH", `/appStoreVersions/${v.id}/relationships/build`, { data: { type: "builds", id: build.id } });
  console.log(`  Build ${build.attributes.version} (uploaded ${build.attributes.uploadedDate.slice(0, 10)}).`);

  step("Review notes");
  const detail = await asc("GET", `/appStoreVersions/${v.id}/appStoreReviewDetail`).catch(() => null);
  if (detail?.data) {
    await asc("PATCH", `/appStoreReviewDetails/${detail.data.id}`, {
      data: { type: "appStoreReviewDetails", id: detail.data.id, attributes: { notes: store.reviewNotes } },
    });
    console.log("  Updated (sign-in and contact details kept).");
  } else {
    // A brand-new version page: copy the sign-in and contact details from the last version that had them.
    const past = await asc("GET", `/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`);
    let from = null;
    for (const p of past.data) {
      if (p.id === v.id) continue;
      const d = await asc("GET", `/appStoreVersions/${p.id}/appStoreReviewDetail`).catch(() => null);
      if (d?.data) {
        from = d.data.attributes;
        break;
      }
    }
    if (!from) throw new Error("No earlier review details to copy the sign-in and contact details from. Fill them in once in App Store Connect.");
    const keep = ["contactFirstName", "contactLastName", "contactPhone", "contactEmail", "demoAccountName", "demoAccountPassword", "demoAccountRequired"];
    await asc("POST", "/appStoreReviewDetails", {
      data: {
        type: "appStoreReviewDetails",
        attributes: { ...Object.fromEntries(keep.map((k) => [k, from[k]])), notes: store.reviewNotes },
        relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: v.id } } },
      },
    });
    console.log("  Added, with the sign-in and contact details from the last version.");
  }

  if (!submit) {
    step("Ready, not sent");
    console.log("  Check the version page in App Store Connect, then run this again with Submit ticked.");
    return;
  }

  step("Submitting for review");
  // Reuse a submission that was started but never sent (one per app at a time), else start one.
  const draft = await asc("GET", `/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW&limit=1`);
  const sub =
    draft.data[0] ??
    (await asc("POST", "/reviewSubmissions", {
      data: { type: "reviewSubmissions", attributes: { platform: "IOS" }, relationships: { app: { data: { type: "apps", id: app.id } } } },
    })).data;
  await asc("POST", "/reviewSubmissionItems", {
    data: {
      type: "reviewSubmissionItems",
      relationships: {
        reviewSubmission: { data: { type: "reviewSubmissions", id: sub.id } },
        appStoreVersion: { data: { type: "appStoreVersions", id: v.id } },
      },
    },
  });
  await asc("PATCH", `/reviewSubmissions/${sub.id}`, { data: { type: "reviewSubmissions", id: sub.id, attributes: { submitted: true } } });
  console.log(`  ${version} is waiting for review. It won't go live until you release it.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`\n✗ ${e.message}`);
    process.exit(1);
  });
}
