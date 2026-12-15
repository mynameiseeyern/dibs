import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, Text, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { CREW_EMOJI, cleanCrew, type NewCrewResponse } from "@dibs/shared/crews";
import { CREW_KINDS, CREW_KIND_COPY, type CrewKind } from "@dibs/shared/crew-kinds";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Hint from "@/components/ui/hint";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import * as LinkButton from "@/components/ui/link-button";
import { TopBar } from "@/components/dibby/top-bar";
import { NeedsAccount } from "@/components/dibby/crews-strip";
import { CrewEmojiPicker } from "@/components/dibby/crew-emoji-picker";
import { createCrew, inviteLasts, inviteMessage } from "@/lib/crews";
import { useSession } from "@/lib/session";

/** ARV-90: what kind of crew, then name + emoji, as quick as starting a group chat, then share the invite link. */
export default function NewCrew() {
  const { state } = useSession();
  const [kind, setKind] = useState<CrewKind | null>(null);
  const [made, setMade] = useState<NewCrewResponse | null>(null);
  if (state.status !== "signedIn") return <NeedsAccount />;
  if (made) return <Ready made={made} />;
  return kind ? <Name kind={kind} onBack={() => setKind(null)} onMade={setMade} /> : <Kind onPick={setKind} />;
}

const KIND_ART: Record<CrewKind, number> = {
  mates: require("../../assets/dibby/crew/kinds/mates.webp"),
  sports: require("../../assets/dibby/crew/kinds/sports.webp"),
  house: require("../../assets/dibby/crew/kinds/house.webp"),
  trip: require("../../assets/dibby/crew/kinds/trip.webp"),
  club: require("../../assets/dibby/crew/kinds/club.webp"),
  work: require("../../assets/dibby/crew/kinds/work.webp"),
};

/** Step 1: what kind of crew. It only sets starting defaults (crew-kinds.ts). */
function Kind({ onPick }: { onPick: (k: CrewKind) => void }) {
  const [picked, setPicked] = useState<CrewKind | null>(null);
  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar />
      <ScrollView contentContainerClassName="gap-5 p-4">
        <View className="gap-2">
          <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
            What kind of crew is it?
          </Text>
          <Text className="text-paragraph-lg text-text-sub-600">We&rsquo;ll set it up to suit. You can change things after.</Text>
        </View>
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap justify-between gap-y-3">
          {CREW_KINDS.map((k) => {
            const on = picked === k;
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${CREW_KIND_COPY[k].label}. ${CREW_KIND_COPY[k].line}`}
                onPress={() => setPicked(k)}
                className={`w-[48.5%] overflow-hidden rounded-lg border-2 bg-bg-white-0 active:scale-[0.96] ${on ? "border-primary-base" : "border-stroke-soft-200"}`}
              >
                <View className="aspect-[4/3] w-full overflow-hidden bg-bg-weak-50">
                  <Image source={KIND_ART[k]} style={{ width: "100%", height: "100%", transform: [{ scale: 1.12 }] }} contentFit="cover" accessible={false} />
                  {on ? (
                    <View className="absolute right-2 top-2 size-6 items-center justify-center rounded-full bg-primary-base">
                      <Icon name="check-line" className="text-[16px] leading-[18px] text-static-white" />
                    </View>
                  ) : null}
                </View>
                <View className="gap-0.5 px-3 pb-3 pt-2.5">
                  <Text className="text-label-md text-text-strong-950">{CREW_KIND_COPY[k].label}</Text>
                  <Text className="text-paragraph-xs text-text-sub-600">{CREW_KIND_COPY[k].line}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text className="text-center text-paragraph-sm text-text-soft-400">Not quite any of these? Pick Mates.</Text>
      </ScrollView>
      <View className="p-4">
        <Button.Root size="large" block disabled={!picked} onPress={() => picked && onPick(picked)}>
          {picked ? `Continue with ${CREW_KIND_COPY[picked].label}` : "Pick one to continue"}
        </Button.Root>
      </View>
    </SafeAreaView>
  );
}

function Name({ kind, onBack, onMade }: { kind: CrewKind; onBack: () => void; onMade: (m: NewCrewResponse) => void }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState<string>(CREW_EMOJI[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    const crew = cleanCrew(name, emoji);
    if (!crew) return setError(name.trim() ? "Pick one emoji for your crew." : "Give your crew a name.");
    setBusy(true);
    setError(null);
    try {
      onMade(await createCrew(crew.name, crew.emoji, kind));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView contentContainerClassName="gap-6 p-4" keyboardShouldPersistTaps="handled">
          <View className="gap-2">
            <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
              Name your crew
            </Text>
            <Text className="text-paragraph-lg text-text-sub-600">{CREW_KIND_COPY[kind].pitch}</Text>
            <View className="flex-row items-center gap-2">
              <Text className="text-label-sm text-text-sub-600">{CREW_KIND_COPY[kind].label}</Text>
              <LinkButton.Root variant="primary" onPress={onBack} accessibilityLabel="Change the kind of crew">
                Change
              </LinkButton.Root>
            </View>
          </View>

          <View className="flex-row items-center gap-3">
            <View accessibilityLabel={`Crew emoji ${emoji}`} className="size-16 items-center justify-center rounded-lg bg-primary-lighter">
              <Text className="text-[34px] leading-[40px]">{emoji}</Text>
            </View>
            <View className="flex-1 gap-1">
              <Label.Root>Crew name</Label.Root>
              <Input.Root size="large">
                <Input.Wrapper>
                  <Input.Input value={name} onChangeText={setName} placeholder={CREW_KIND_COPY[kind].example} maxLength={40} autoFocus returnKeyType="done" onSubmitEditing={make} />
                </Input.Wrapper>
              </Input.Root>
            </View>
          </View>

          <CrewEmojiPicker emoji={emoji} onChange={setEmoji} />

          {error ? (
            <Hint.Root hasError>
              <Hint.Icon name="error-warning-fill" />
              {error}
            </Hint.Root>
          ) : null}
        </ScrollView>
        <View className="p-4">
          <Button.Root size="large" block disabled={busy} onPress={make}>
            {busy ? "Making it…" : "Make the crew"}
          </Button.Root>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Straight after: the invite link, ready for the group chat. */
function Ready({ made }: { made: NewCrewResponse }) {
  const { crew, invite } = made;
  const share = () => Share.share(Platform.OS === "ios" ? { message: inviteMessage(crew, ""), url: invite.url } : { message: inviteMessage(crew, invite.url) }).catch(() => {});
  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar />
      <ScrollView contentContainerClassName="items-center gap-4 p-4 pt-10">
        <View className="size-24 items-center justify-center rounded-full bg-primary-lighter">
          <Text className="text-[52px] leading-[60px]">{crew.emoji}</Text>
        </View>
        <Text accessibilityRole="header" className="text-center text-title-h3 text-text-strong-950">
          {crew.name} is ready
        </Text>
        <Text className="text-center text-paragraph-lg text-text-sub-600">Send the link to your crew. They ask to join, you say yes.</Text>
        <Text className="text-paragraph-sm text-text-soft-400">{inviteLasts(invite)}</Text>
      </ScrollView>
      <View className="gap-3 p-4">
        <Button.Root size="large" block onPress={share}>
          <Button.Icon name="share-forward-line" />
          Share the link
        </Button.Root>
        <LinkButton.Root variant="gray" className="self-center" onPress={() => router.replace(`/crews/${crew.id}`)}>
          Done
        </LinkButton.Root>
      </View>
    </SafeAreaView>
  );
}
