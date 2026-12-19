"use client";

import { useState, useTransition } from "react";
import { BRING_ITEM_MAX, KIT_FEATURES, PRIVATE_NOTE_MAX, type KitFeature, type KitField, type PlanKitDetail } from "@dibs/shared/plan-kits";
import * as Button from "@/components/ui/button";
import * as Input from "@/components/ui/input";
import * as Modal from "@/components/ui/modal";
import * as Textarea from "@/components/ui/textarea";
import * as Label from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { FormError } from "@/components/Field";
import { ExtraRow, Group, Row, TextSheet } from "./EditPlan";

type Result = { error?: string };

export interface KitEditProps {
  kit: PlanKitDetail;
  actions: {
    setFeature: (feature: KitFeature, on: boolean) => Promise<Result>;
    setPrivateNote: (v: string) => Promise<Result>;
    setField: (field: KitField, v: string) => Promise<Result>;
    addItem: (label: string) => Promise<Result>;
    removeItem: (id: string) => Promise<Result>;
  };
}

/**
 * The plan kit in Edit plan (P-ARV-7): switch the bring list and private details on or off, fill in
 * the private note, the list, and the fields this kind of plan has (meeting point, dress code…).
 * Each saves on its own, like the rest of Edit plan.
 */
export function KitEdit({ kit, actions }: KitEditProps) {
  const [sheet, setSheet] = useState<"note" | "bring" | KitField | null>(null);
  const close = () => setSheet(null);
  const on = (f: KitFeature) => kit.features_on.includes(f);
  const field = kit.editable_fields.find((f) => f.id === sheet);

  return (
    <>
      <Group label="For this kind of plan">
        {KIT_FEATURES.map((f) => (
          <ExtraRow key={f.id} label={f.label} hint={f.hint} on={on(f.id)} save={(v) => actions.setFeature(f.id, v)} />
        ))}
        {on("private_details") && (
          <Row label="Private details" value={kit.private_note ? kit.private_note.replace(/\s+/g, " ") : "None yet"} onOpen={() => setSheet("note")} />
        )}
        {on("bring_list") && (
          <Row label="What to bring" value={kit.bring.length ? `${kit.bring.length} ${kit.bring.length === 1 ? "thing" : "things"}` : "Nothing yet"} onOpen={() => setSheet("bring")} />
        )}
        {kit.editable_fields.map((f) => (
          <Row key={f.id} label={f.label} value={f.value || "None"} onOpen={() => setSheet(f.id)} />
        ))}
      </Group>

      <TextSheet open={sheet === "note"} onClose={close} title="Private details" name="private_note" save={actions.setPrivateNote}>
        <div className="db-stack">
          <Label.Root htmlFor="private_note">Only people going can see this</Label.Root>
          <Textarea.Root id="private_note" name="private_note" defaultValue={kit.private_note ?? ""} maxLength={PRIVATE_NOTE_MAX} rows={4} placeholder="Unit 4, buzz 04. Text me when you're downstairs." />
          <p className="paragraph-xs muted">It&rsquo;s not in the link preview, the share message or anything Dibby sees.</p>
        </div>
      </TextSheet>

      {field && (
        <TextSheet
          open
          onClose={close}
          title={field.label}
          field={{ label: field.label, name: field.id, defaultValue: field.value, maxLength: field.max, placeholder: field.placeholder, autoComplete: "off", inputMode: field.id === "tickets" ? "url" : undefined }}
          body={field.id === "tickets" ? "Paste the link to buy tickets. Everyone buys their own, so tickets never go on the bill." : undefined}
          save={(v) => actions.setField(field.id, v)}
        />
      )}

      <BringSheet open={sheet === "bring"} onClose={close} items={kit.bring} add={actions.addItem} remove={actions.removeItem} />
    </>
  );
}

function BringSheet({ open, onClose, items, add, remove }: { open: boolean; onClose: () => void; items: PlanKitDetail["bring"]; add: (l: string) => Promise<Result>; remove: (id: string) => Promise<Result> }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Modal.Root open={open} onOpenChange={(o) => !o && (setError(undefined), onClose())}>
      <Modal.Content>
        <Modal.Header title="What to bring" description="List what's needed. People going call dibs on what they'll bring." />
        <Modal.Body>
          <div className="db-stack">
            {items.length > 0 && (
              <ul className="bring-edit">
                {items.map((i) => (
                  <li key={i.id} className="bring-edit__item">
                    <span className="paragraph-sm">{i.label}</span>
                    {i.claimed_by && <span className="paragraph-xs muted">{i.claimed_by.name}&rsquo;s on it</span>}
                    <Button.Root
                      type="button"
                      variant="neutral"
                      mode="ghost"
                      size="small"
                      iconOnly
                      aria-label={`Take ${i.label} off the list`}
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const r = await remove(i.id);
                          if (r.error) toast.error(r.error);
                        })
                      }
                    >
                      <Button.Icon as="i" className="ri-close-line" />
                    </Button.Root>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="bring-edit__add"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const label = String(new FormData(form).get("item") ?? "");
                start(async () => {
                  const r = await add(label);
                  if (r.error) setError(r.error);
                  else {
                    setError(undefined);
                    form.reset();
                  }
                });
              }}
            >
              <Input.Root className="flex-1">
                <Input.Wrapper>
                  <Input.Input name="item" maxLength={BRING_ITEM_MAX} placeholder="Ice, a speaker, chips…" aria-label="Something to bring" autoComplete="off" />
                </Input.Wrapper>
              </Input.Root>
              <Button.Root type="submit" variant="primary" mode="lighter" disabled={pending}>
                Add
              </Button.Root>
            </form>
            <FormError error={error} />
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Modal.Close asChild>
            <Button.Root variant="neutral" mode="stroke" size="large" block>
              Done
            </Button.Root>
          </Modal.Close>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}
