import QRCode from "qrcode";
import * as Button from "@/components/ui/button";
import { inApp, type Device } from "@/lib/beta";

/**
 * Getting the app, for /app: the App Store on iPhone, Play testing on Android while it's open.
 * Phones get the steps for their phone; a computer gets a QR code for this same page. With `next`
 * (a crew invite or plan they were opening), the last step takes them back to it in the app.
 */
export async function BetaSteps({ ios, android, device, next, pageUrl }: { ios: string; android: string | null; device: Device; next: string | null; pageUrl: string }) {
  if (device === "desktop") {
    const svg = await QRCode.toString(pageUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return (
      <div className="beta-qr">
        <div className="beta-qr__code" role="img" aria-label="QR code for this page" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="paragraph-md muted">
          Scan it with your phone&rsquo;s camera to get the app on iPhone{android ? ", or the beta on Android" : ""}.
        </p>
      </div>
    );
  }

  const open = next ? (
    <li>
      <strong>{next.startsWith("/c/") ? "Open your invite" : "Open your plan"}</strong>
      <span className="muted">Once it&rsquo;s in, tap this to pick up where you left off.</span>
      <Button.Root asChild variant="primary" mode="stroke" size="medium">
        <a href={inApp(next)}>{next.startsWith("/c/") ? "Open your invite" : "Open your plan"}</a>
      </Button.Root>
    </li>
  ) : null;
  const signIn = (
    <li>
      <strong>Sign in with your email</strong>
      <span className="muted">The same one as here, so your plans are waiting.</span>
    </li>
  );

  if (device === "ios")
    return (
      <ol className="beta-steps">
        <li>
          <strong>Get it on the App Store</strong>
          <span className="muted">Free. Tap Get, then open it.</span>
          <Button.Root asChild variant="dibs" size="medium">
            <a href={ios}>
              <i className="ri-apple-fill db-icon" aria-hidden="true" />
              Get the Dibby app
            </a>
          </Button.Root>
        </li>
        {signIn}
        {open}
      </ol>
    );

  if (device === "android" && android)
    return (
      <ol className="beta-steps">
        <li>
          <strong>Join the test</strong>
          <span className="muted">Opens Google Play. Tap Become a tester, then download it.</span>
          <Button.Root asChild variant="dibs" size="medium">
            <a href={android}>
              <i className="ri-google-play-fill db-icon" aria-hidden="true" />
              Join the Dibby test
            </a>
          </Button.Root>
        </li>
        {signIn}
        {open}
      </ol>
    );

  // A phone the beta isn't on yet.
  return null;
}
