import { useState } from "react";
import { Text } from "react-native";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import * as Textarea from "@/components/ui/textarea";

/**
 * After "Breaks the law" in a report sheet: which law, and how (EU Digital Services Act Art 16
 * asks for a reasoned explanation). Optional, so nobody's stuck if they don't know.
 */
export function LawNote({ busy, onSend, onBack }: { busy: boolean; onSend: (note: string) => void; onBack: () => void }) {
  const [note, setNote] = useState("");
  return (
    <>
      <Modal.Header title="Which law does it break?" description="A line on what and why helps us check it fast." />
      <Modal.Body>
        <Textarea.Root value={note} onChangeText={setNote} maxLength={500} rows={3} placeholder="e.g. It's someone's private photo shared without asking">
          <Textarea.CharCounter current={note.length} max={500} />
        </Textarea.Root>
        <Text className="mt-2 text-paragraph-xs text-text-sub-600">It stays private. We look at every report within 24 hours.</Text>
      </Modal.Body>
      <Modal.Footer>
        <Button.Root size="large" block disabled={busy} onPress={() => onSend(note.trim())}>
          {busy ? "Sending…" : "Send report"}
        </Button.Root>
        <Button.Root variant="neutral" mode="lighter" size="large" block disabled={busy} onPress={onBack}>
          Back
        </Button.Root>
      </Modal.Footer>
    </>
  );
}
