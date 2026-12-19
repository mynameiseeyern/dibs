import { Children, Fragment, isValidElement, useCallback, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { BRING_ITEM_MAX, KIT_FEATURES, PRIVATE_NOTE_MAX, type KitField, type PlanKitDetail } from "@dibs/shared/plan-kits";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import * as Modal from "@/components/ui/modal";
import * as Switch from "@/components/ui/switch";
import * as Textarea from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { addBringItem, getKit, removeBringItem, setKitFeature, setKitField, setPrivateNote } from "@/lib/kit";

/**
 * The plan kit in the app's Edit plan (P-ARV-7), the same as the web's KitEdit: switch the bring list
 * and private details on or off, write the private note, fill the list, and set the kind's fields.
 * Loads its own data (GET /kit), so Edit plan's state stays as it was; remount it to reload.
 * Nothing shows on servers from before kits.
 */
export function KitEdit({ slug }: { slug: string }) {
  const [kit, setKit] = useState<PlanKitDetail | null>(null);
  const [sheet, setSheet] = useState<"note" | "bring" | KitField | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getKit(slug)
        .then(setKit)
        .catch(() => setKit(null));
    }, [slug])
  );

  async function run(p: Promise<PlanKitDetail>, done?: string): Promise<boolean> {
    setBusy(true);
    try {
      setKit(await p);
      if (done) toast.success(done);
      return true;
    } catch (e) {
      toast.error("Couldn't save that", { description: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!kit?.is_host) return null;
  const on = (f: string) => kit.features_on.includes(f as never);
  const field = kit.editable_fields.find((f) => f.id === sheet);
  const close = () => setSheet(null);

  return (
    <>
      <Group label="For this kind of plan">
        {KIT_FEATURES.map((f) => (
          <SwitchRow key={f.id} label={f.label} hint={f.hint} on={on(f.id)} disabled={busy} onChange={(v) => run(setKitFeature(slug, f.id, v))} />
        ))}
        {on("private_details") ? <Row label="Private details" value={kit.private_note ? kit.private_note.replace(/\s+/g, " ") : "None yet"} onPress={() => setSheet("note")} /> : null}
        {on("bring_list") ? (
          <Row label="What to bring" value={kit.bring.length ? `${kit.bring.length} ${kit.bring.length === 1 ? "thing" : "things"}` : "Nothing yet"} onPress={() => setSheet("bring")} />
        ) : null}
        {kit.editable_fields.map((f) => (
          <Row key={f.id} label={f.label} value={f.value || "None"} onPress={() => setSheet(f.id)} />
        ))}
      </Group>

      <TextSheet
        open={sheet === "note"}
        title="Private details"
        hint="Only people going can see this. It's not in the link preview, the share message or anything Dibby sees."
        initial={kit.private_note ?? ""}
        max={PRIVATE_NOTE_MAX}
        multiline
        placeholder="Unit 4, buzz 04. Text me when you're downstairs."
        busy={busy}
        onClose={close}
        onSave={async (v) => (await run(setPrivateNote(slug, v), "Saved")) && close()}
      />
      {field ? (
        <TextSheet
          open
          title={field.label}
          hint={field.id === "tickets" ? "Paste the link to buy tickets. Everyone buys their own, so tickets never go on the bill." : undefined}
          initial={field.value}
          max={field.max}
          placeholder={field.placeholder}
          url={field.id === "tickets"}
          busy={busy}
          onClose={close}
          onSave={async (v) => (await run(setKitField(slug, field.id, v), "Saved")) && close()}
        />
      ) : null}
      <BringSheet open={sheet === "bring"} kit={kit} busy={busy} onClose={close} add={(l) => run(addBringItem(slug, l))} remove={(id) => run(removeBringItem(slug, id))} />
    </>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-1">
      <Text accessibilityRole="header" className="pb-1 text-subheading-sm uppercase text-text-soft-400">
        {label}
      </Text>
      <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-3">
        {Children.toArray(children)
          .filter(isValidElement)
          .map((child, i) => (
            <Fragment key={i}>
              {i > 0 ? <View className="h-px bg-stroke-soft-200" /> : null}
              {child}
            </Fragment>
          ))}
      </View>
    </View>
  );
}

function Row({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} className="min-h-12 flex-row items-center gap-3 py-3 active:opacity-70">
      <Text className="w-28 text-label-sm text-text-sub-600">{label}</Text>
      <Text numberOfLines={1} className="flex-1 text-paragraph-md text-text-strong-950">
        {value}
      </Text>
      <Icon name="arrow-right-s-line" className="text-[20px] leading-[22px] text-text-soft-400" />
    </Pressable>
  );
}

function SwitchRow({ label, hint, on, disabled, onChange }: { label: string; hint: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  return (
    <View className="min-h-12 flex-row items-center gap-3 py-3">
      <View className="flex-1 gap-0.5">
        <Text className="text-label-md text-text-strong-950">{label}</Text>
        <Text className="text-paragraph-xs text-text-sub-600">{hint}</Text>
      </View>
      <Switch.Root checked={on} disabled={disabled} onCheckedChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

function TextSheet(p: { open: boolean; title: string; hint?: string; initial: string; max: number; multiline?: boolean; placeholder?: string; url?: boolean; busy: boolean; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(p.initial);
  const [was, setWas] = useState(p.open);
  if (p.open !== was) {
    setWas(p.open);
    if (p.open) setV(p.initial);
  }
  return (
    <Modal.Root open={p.open} onOpenChange={(o) => !o && p.onClose()}>
      <Modal.Content>
        <Modal.Header title={p.title} description={p.hint} />
        <Modal.Body>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            {p.multiline ? (
              <Textarea.Root value={v} onChangeText={setV} maxLength={p.max} placeholder={p.placeholder}>
                <Textarea.CharCounter current={v.length} max={p.max} />
              </Textarea.Root>
            ) : (
              <Input.Root size="large">
                <Input.Wrapper>
                  <Input.Input
                    value={v}
                    onChangeText={setV}
                    maxLength={p.max}
                    placeholder={p.placeholder}
                    autoCapitalize={p.url ? "none" : "sentences"}
                    keyboardType={p.url ? "url" : "default"}
                    returnKeyType="done"
                    onSubmitEditing={() => p.onSave(v.trim())}
                  />
                </Input.Wrapper>
              </Input.Root>
            )}
          </KeyboardAvoidingView>
        </Modal.Body>
        <Modal.Footer>
          <Button.Root size="large" block disabled={p.busy} onPress={() => p.onSave(v.trim())}>
            {p.busy ? "Saving…" : "Save"}
          </Button.Root>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}

function BringSheet({ open, kit, busy, onClose, add, remove }: { open: boolean; kit: PlanKitDetail; busy: boolean; onClose: () => void; add: (l: string) => Promise<boolean>; remove: (id: string) => Promise<boolean> }) {
  const [v, setV] = useState("");
  const submit = async () => {
    if (v.trim() && (await add(v.trim()))) setV("");
  };
  return (
    <Modal.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <Modal.Header title="What to bring" description="List what's needed. People going call dibs on what they'll bring." />
        <Modal.Body>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="gap-3">
            {kit.bring.map((i) => (
              <View key={i.id} className="min-h-11 flex-row items-center gap-2 border-b border-stroke-soft-200">
                <Text className="flex-1 text-paragraph-md text-text-strong-950">{i.label}</Text>
                {i.claimed_by ? <Text className="text-paragraph-xs text-text-sub-600">{i.claimed_by.name}&apos;s on it</Text> : null}
                <Pressable accessibilityRole="button" accessibilityLabel={`Take ${i.label} off the list`} disabled={busy} hitSlop={12} onPress={() => remove(i.id)} className="h-11 w-11 items-center justify-center">
                  <Icon name="close-line" className="text-[20px] leading-[22px] text-text-sub-600" />
                </Pressable>
              </View>
            ))}
            <View className="flex-row items-center gap-2">
              <Input.Root className="flex-1">
                <Input.Wrapper>
                  <Input.Input value={v} onChangeText={setV} maxLength={BRING_ITEM_MAX} placeholder="Ice, a speaker, chips…" accessibilityLabel="Something to bring" returnKeyType="done" onSubmitEditing={submit} />
                </Input.Wrapper>
              </Input.Root>
              <Button.Root variant="primary" mode="lighter" disabled={busy || !v.trim()} onPress={submit}>
                Add
              </Button.Root>
            </View>
          </KeyboardAvoidingView>
        </Modal.Body>
        <Modal.Footer>
          <Button.Root variant="neutral" mode="stroke" size="large" block onPress={onClose}>
            Done
          </Button.Root>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}
