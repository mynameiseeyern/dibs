import { useEffect, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as Button from "@/components/ui/button";
import * as DigitInput from "@/components/ui/digit-input";
import * as Hint from "@/components/ui/hint";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import * as LinkButton from "@/components/ui/link-button";
import { AgreeLine } from "@/components/dibby/agree-line";
import { sendCode } from "@/lib/api";
import { useSession } from "@/lib/session";
import { TopBar } from "@/components/dibby/top-bar";
import { SiteFooter, Wordmark } from "@/components/dibby/brand";
import { DIBBY } from "@/components/dibby/flow";
import { toast } from "@/components/ui/toast";
import { useColour } from "@/lib/theme";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Seconds before "Send a new one" comes back, so a slow inbox doesn't get three emails. */
const RESEND_AFTER = 30;

/**
 * The web's /login, centred: logo, "Sign in to Dibby", email, Email me a link, the legal footer.
 * The email has a link (it opens the app) and a 6-digit code, so after sending, both work here.
 * `?email=` fills it in and sends straight away (the chat's email box); `?next=` is where to go after.
 */
export default function SignIn() {
  const { signIn } = useSession();
  const params = useLocalSearchParams<{ email?: string; next?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const spinner = useColour("text-sub-600");

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (params.email) send();
    // Only on arrival with an email from the chat's box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send() {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setError("That email doesn't look right.");
    setBusy(true);
    setError(null);
    try {
      await sendCode(e);
      if (sentTo === e) toast.success("Sent a new one", { description: "Use the newest code, the old one won't work." });
      setSentTo(e);
      setCode("");
      setWait(RESEND_AFTER);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(value = code) {
    if (!sentTo || value.length < 6) return;
    setBusy(true);
    setError(null);
    try {
      const me = await signIn(sentTo, value);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace(!me.name ? "/name" : params.next?.startsWith("/") ? (params.next as "/") : "/");
    } catch (err) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError((err as Error).message);
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView contentContainerClassName={sentTo ? "flex-grow gap-4 px-4 pb-8 pt-2" : "flex-grow justify-center gap-4 px-4 pb-8"} keyboardShouldPersistTaps="handled">
          {sentTo ? (
            <>
              <Image source={DIBBY.phone} style={{ width: 112, height: 112 }} className="-ml-3" accessible={false} />
              <View className="gap-2">
                <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
                  Check your email
                </Text>
                <Text className="text-paragraph-md text-text-sub-600">
                  We sent a code to <Text className="text-label-md text-text-strong-950">{sentTo}</Text>. Type it in, or tap the link in the email on this phone.
                </Text>
              </View>
              <View className="gap-3 pt-2">
                <DigitInput.Root numInputs={6} value={code} onChange={(v) => (setCode(v), setError(null))} onComplete={verify} hasError={Boolean(error)} disabled={busy} autoFocus />
                {busy ? (
                  <View className="min-h-5 flex-row items-center gap-2" accessibilityLiveRegion="polite">
                    <ActivityIndicator size="small" color={spinner} />
                    <Text className="text-paragraph-sm text-text-sub-600">Checking your code…</Text>
                  </View>
                ) : error ? (
                  <Hint.Root hasError>
                    <Hint.Icon name="error-warning-fill" />
                    {error}
                  </Hint.Root>
                ) : (
                  <Text className="min-h-5 text-paragraph-sm text-text-sub-600">Not there? Check your junk folder.</Text>
                )}
              </View>
              <View className="flex-row flex-wrap items-center gap-x-4 gap-y-2 pt-2">
                {wait > 0 ? (
                  <Text className="text-label-sm text-text-disabled-300">Send a new one in {wait}s</Text>
                ) : (
                  <LinkButton.Root variant="primary" disabled={busy} onPress={send}>
                    Send a new one
                  </LinkButton.Root>
                )}
                <LinkButton.Root variant="gray" disabled={busy} onPress={() => (setSentTo(null), setError(null), setCode(""))}>
                  Use another email
                </LinkButton.Root>
              </View>
            </>
          ) : (
            <>
              <Wordmark />
              <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
                Sign in to Dibby
              </Text>
              <Text className="text-paragraph-md text-text-sub-600">We&rsquo;ll email you a link, no password. Your plans come with you to any device.</Text>
              <View className="gap-1">
                <Label.Root>Email</Label.Root>
                <Input.Root size="large" hasError={Boolean(error)}>
                  <Input.Wrapper>
                    <Input.Icon name="mail-line" />
                    <Input.Input
                      value={email}
                      onChangeText={setEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      returnKeyType="send"
                      onSubmitEditing={send}
                    />
                  </Input.Wrapper>
                </Input.Root>
                {error ? (
                  <Hint.Root hasError>
                    <Hint.Icon name="error-warning-fill" />
                    {error}
                  </Hint.Root>
                ) : null}
              </View>
              <Button.Root size="large" block disabled={busy || !email.trim()} onPress={send}>
                {busy ? "Sending…" : "Email me a link"}
              </Button.Root>
              <AgreeLine />
            </>
          )}
          {sentTo ? null : <SiteFooter />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
