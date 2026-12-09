import { useState } from "react";
import { Linking, Pressable, Share, Text, View } from "react-native";
import type { CrewDetail } from "@dibs/shared/crews";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { resetCrewCalendar } from "@/lib/crews";

/**
 * Crew settings: the crew's plans in your own calendar (ARV-101). The same sheet as your own
 * calendar link on Account: subscribe, Google, share, reset. Hidden on servers from before it.
 */
export function CrewCalendar({ detail, onChange }: { detail: CrewDetail; onChange: (d: CrewDetail) => void }) {
  const [open, setOpen] = useState(false);
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const url = detail.calendar_url;
  if (!url) return null;
  const webcal = url.replace(/^https?:\/\//, "webcal://");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const name = detail.crew.name;

  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} className="min-h-11 flex-row items-center gap-3">
        <View className="flex-1 gap-0.5">
          <Text className="text-label-md text-text-strong-950">Calendar</Text>
          <Text className="text-paragraph-sm text-text-sub-600">{name}&rsquo;s locked-in plans, in your phone&rsquo;s calendar</Text>
        </View>
        <Icon name="arrow-right-s-line" className="text-[20px] text-text-soft-400" />
      </Pressable>

      <Modal.Root open={open} onOpenChange={setOpen}>
        <Modal.Content>
          <Modal.Header
            icon="calendar-check-line"
            title={`${name} in your calendar`}
            description="Your crew's plans land in your calendar once they've got a time, even ones you're not going to. If one's called off, it disappears."
          />
          <Modal.Body className="gap-3">
            <Button.Root size="large" block onPress={() => Linking.openURL(webcal)}>
              <Button.Icon name="calendar-check-line" />
              Subscribe in Calendar
            </Button.Root>
            <Button.Root variant="neutral" mode="stroke" size="large" block onPress={() => Linking.openURL(google)}>
              <Button.Icon name="google-line" />
              Add to Google Calendar
            </Button.Root>
            <Button.Root variant="neutral" mode="ghost" block onPress={() => Share.share({ message: url })}>
              <Button.Icon name="share-line" />
              Share link for another calendar
            </Button.Root>
            <Text className="text-paragraph-xs text-text-sub-600">
              Updates about every hour (Google takes longer). Only works while you&rsquo;re in the crew. Don&rsquo;t share this link, since anyone who has it can
              see the crew&rsquo;s plans.{" "}
              <Text
                accessibilityRole="button"
                onPress={() => {
                  setOpen(false);
                  setReset(true);
                }}
                className="underline"
              >
                Reset link
              </Text>
            </Text>
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>

      <Modal.Root open={reset} onOpenChange={(o) => !busy && setReset(o)}>
        <Modal.Content>
          <Modal.Header title="Reset this crew's calendar link?" description="The old link stops working, so any calendar using it stops updating. Subscribe again with the new one." />
          <Modal.Footer>
            <Button.Root
              variant="error"
              mode="lighter"
              size="large"
              block
              disabled={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  onChange(await resetCrewCalendar(detail.crew.id));
                  toast.success("New link made", { description: "Subscribe again with it." });
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setBusy(false);
                  setReset(false);
                }
              }}
            >
              {busy ? "Resetting…" : "Reset link"}
            </Button.Root>
            <Modal.Close>
              <Button.Root variant="neutral" mode="stroke" size="large" block>
                Keep it
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}
