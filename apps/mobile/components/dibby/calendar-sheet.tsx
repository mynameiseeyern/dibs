// Add to calendar, with a choice (the web's AddToCalendar sheet): the phone's own calendar, or
// Google's or Outlook's add-event page for people who keep their plans there instead.

import { Linking, Platform } from "react-native";
import type { PlanDetail } from "@dibs/shared/api";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { addPlanToCalendar } from "@/lib/calendar";

/** iOS shows one sheet at a time: let this one close before the calendar's opens. */
const AFTER_SHEET = 350;

export function CalendarSheet({ slug, detail, open, onOpenChange }: { slug: string; detail: PlanDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const links = detail.calendar_links;
  const pick = (go: () => Promise<unknown>) => {
    onOpenChange(false);
    setTimeout(() => go().catch(() => toast.error("Couldn't open that calendar")), AFTER_SHEET);
  };

  return (
    <Modal.Root open={open} onOpenChange={onOpenChange}>
      <Modal.Content>
        <Modal.Header title="Add to calendar" />
        <Modal.Footer>
          <Button.Root variant="neutral" mode="lighter" size="large" block onPress={() => pick(() => addPlanToCalendar(slug, detail))}>
            <Button.Icon name={Platform.OS === "ios" ? "apple-fill" : "calendar-line"} />
            {Platform.OS === "ios" ? "Apple Calendar" : "This phone's calendar"}
          </Button.Root>
          {links ? (
            <>
              <Button.Root variant="neutral" mode="lighter" size="large" block onPress={() => pick(() => Linking.openURL(links.google))}>
                <Button.Icon name="google-fill" />
                Google Calendar
              </Button.Root>
              <Button.Root variant="neutral" mode="lighter" size="large" block onPress={() => pick(() => Linking.openURL(links.outlook))}>
                <Button.Icon name="microsoft-fill" />
                Outlook
              </Button.Root>
              <Button.Root variant="neutral" mode="lighter" size="large" block onPress={() => pick(() => Linking.openURL(links.office))}>
                <Button.Icon name="briefcase-line" />
                Outlook for work
              </Button.Root>
            </>
          ) : null}
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}
