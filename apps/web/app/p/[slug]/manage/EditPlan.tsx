"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import type { DibbyVolume, Vibe } from "@dibs/shared/types";
import type { CustomPlace } from "@dibs/shared/plans";
import { Field, FormError } from "@/components/Field";
import { DateTimeField } from "@/components/DateTime";
import { VibePick, VIBE_OPTIONS } from "@/components/VibePick";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import * as Switch from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { PlaceSection } from "./PlaceSection";
import { ScenePick } from "./ScenePick";
import { isScene, sceneLabel } from "@dibs/shared/scenes";
import { CategoryPick } from "@/app/new/CategoryPick";
import { DESCRIPTION_MAX, MAX_SPOTS, MIN_SPOTS, PLAN_EXTRAS, type PlanExtra } from "@dibs/shared/plans";
import { HowLongField } from "@/app/new/HowLong";
import { howLong } from "@dibs/shared/duration";
import { MULTI_VOTES } from "@dibs/shared/votes";
import * as Textarea from "@/components/ui/textarea";
import * as Label from "@/components/ui/label";

type Result = { error?: string };

export interface EditPlanProps {
  /** After wrap-up: just the extras. */
  extrasOnly?: boolean;
  status: "voting" | "locked";
  /** "Ask the crew which day works" on the plan page, while the plan hasn't started. */
  askWhenHref?: string;
  title: string;
  category: string | null;
  description: string | null;
  /** The painted scene they picked, or null while it matches the plan. */
  scene: string | null;
  startsAt: string | null;
  /** Minutes, or null for no end time. */
  duration: number | null;
  /** The organiser's own categories (signed in), for the picker. */
  savedCategories: string[];
  signedIn: boolean;
  /** Extras switched off on this plan. */
  extrasOff: string[];
  /** Display values, already formatted on the server. */
  whenLabel: string | null;
  deadlineLabel: string | null;
  /** datetime-local values in Sydney time. */
  whenInput: string;
  deadlineInput: string;
  venue: string | null;
  area: string | null;
  optionCount: number;
  /** Null: open, no limit. */
  capacity: number | null;
  going: number;
  plusOnes: boolean;
  /** Up to three picks each on the vote (the default), or off: one each. */
  multiVote: boolean;
  vibe: Vibe;
  volume: DibbyVolume;
  /** Locked but not started yet: a way to wrap it up early (it happened sooner, or got sorted elsewhere). */
  wrapEarlyHref?: string | null;
  /** The plan kit's settings (bring list, private details, kit fields): `KitEdit`, after Who's coming. */
  kit?: ReactNode;
  actions: {
    setTitle: (v: string) => Promise<Result>;
    /** `turnedOn`: what the new kind's kit switched on (ARV-156). */
    setCategory: (v: string) => Promise<Result & { turnedOn?: string[] }>;
    setScene: (v: string) => Promise<Result>;
    setDescription: (v: string) => Promise<Result>;
    setWhen: (v: string) => Promise<Result>;
    setDuration: (mins: number | null) => Promise<Result>;
    setArea: (v: string) => Promise<Result>;
    setVoteDeadline: (v: string) => Promise<Result>;
    setCapacity: (n: number | null) => Promise<Result>;
    setPlusOnes: (on: boolean) => Promise<Result>;
    setMultiVote: (on: boolean) => Promise<Result>;
    setExtra: (extra: PlanExtra, on: boolean) => Promise<Result>;
    setPlace: (pick: string | CustomPlace) => Promise<Result>;
    openVote: () => Promise<Result>;
    setVibe: (v: Vibe) => Promise<void>;
    setVolume: (v: DibbyVolume) => Promise<void>;
    cancel: () => Promise<void>;
    /** Only while the plan's the organiser's alone with no bills (canDeletePlan): delete it for good. */
    remove?: () => Promise<{ error?: string }>;
  };
}

const VOLUME = {
  quiet: { label: "Quiet", hint: "Just the useful stuff: vote closing, the day before, and wrapping up. One a day at most." },
  normal: { label: "Normal", hint: "Also chases replies and maybes, and says when someone pulls out. Up to three a day." },
  loud: { label: "Loud", hint: "Everything Normal does, up to five a day." },
} as const;

type SheetId = "title" | "category" | "description" | "scene" | "when" | "duration" | "where" | "deadline" | "spots" | "vibe" | "volume" | "cancel" | "delete";

/**
 * The edit screen as a settings list: each row shows the current value and opens a sheet to
 * change that one thing. Every change saves on its own; there's no Save for the whole page.
 */
export function EditPlan(p: EditPlanProps) {
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const close = () => setSheet(null);
  const voting = p.status === "voting";
  const whereValue = voting
    ? `Vote · ${p.optionCount} ${p.optionCount === 1 ? "place" : "places"}${p.area ? ` around ${p.area}` : ""}`
    : p.venue ?? "Not picked yet";

  const extras = (
    <>
      <Group label="Extras">
        {PLAN_EXTRAS.map((e) => (
          <ExtraRow key={e.id} label={e.label} hint={e.hint} on={!p.extrasOff.includes(e.id)} save={(on) => p.actions.setExtra(e.id, on)} />
        ))}
      </Group>
      <p className="paragraph-xs muted -mt-2">RSVPs are always on. Switching something off hides it; anything already there comes back if you switch it on.</p>
    </>
  );
  if (p.extrasOnly) return extras;

  return (
    <>
      <Group label="The plan">
        <Row label="Name" value={p.title} onOpen={() => setSheet("title")} />
        <Row label="Category" value={p.category ?? "None"} onOpen={() => setSheet("category")} />
        <Row label="Description" value={p.description ? p.description.replace(/\s+/g, " ") : "None"} onOpen={() => setSheet("description")} />
        <Row label="Scene" value={isScene(p.scene) ? sceneLabel(p.scene) : "Matches the plan"} onOpen={() => setSheet("scene")} />
        <Row label="When" value={p.whenLabel ?? "To be decided"} onOpen={() => setSheet("when")} />
        <Row label="How long" value={howLong(p.startsAt, p.duration)} onOpen={() => setSheet("duration")} />
        <Row label="Where" value={whereValue} onOpen={() => setSheet("where")} />
        {voting && <Row label="Vote closes" value={p.deadlineLabel ?? "When you lock it in"} onOpen={() => setSheet("deadline")} />}
        {voting && <MultiVoteRow on={p.multiVote} save={p.actions.setMultiVote} />}
      </Group>

      <Group label="Who's coming">
        <Row label="Spots" value={`${p.capacity === null ? "Open" : `${p.capacity} max`} · ${p.going} going`} onOpen={() => setSheet("spots")} />
        <PlusOnesRow on={p.plusOnes} save={p.actions.setPlusOnes} />
      </Group>

      {p.kit}

      {extras}

      <Group label="Dibby">
        <Row label="How Dibby talks" value={VIBE_OPTIONS.find((v) => v.id === p.vibe)?.name ?? "Chill"} onOpen={() => setSheet("vibe")} />
        <Row label="How chatty" value={VOLUME[p.volume].label} onOpen={() => setSheet("volume")} />
      </Group>

      <div className="edit-plan__danger">
        {p.wrapEarlyHref && (
          <Button.Root asChild variant="neutral" mode="ghost">
            <a href={p.wrapEarlyHref}>
              <i className="ri-flag-line db-icon" aria-hidden="true" />
              Already happened? Wrap it up early
            </a>
          </Button.Root>
        )}
        {/* Just you on it: delete it. Anyone else on it: call it off, so they see what happened. */}
        {p.actions.remove ? (
          <Button.Root type="button" variant="error" mode="ghost" onClick={() => setSheet("delete")}>
            <i className="ri-delete-bin-line db-icon" aria-hidden="true" />
            Delete plan
          </Button.Root>
        ) : (
          <Button.Root type="button" variant="error" mode="ghost" onClick={() => setSheet("cancel")}>
            Call it off
          </Button.Root>
        )}
      </div>

      <TextSheet
        open={sheet === "title"}
        onClose={close}
        title="Name"
        field={{ label: "Name", name: "title", defaultValue: p.title, maxLength: 80, required: true, autoComplete: "off" }}
        save={p.actions.setTitle}
      />
      <TextSheet
        open={sheet === "category"}
        onClose={close}
        title="Category"
        name="category"
        save={async (v) => {
          const r = await p.actions.setCategory(v);
          if (!r.error && r.turnedOn?.length) setTimeout(() => toast.success(`Turned on ${r.turnedOn!.join(", ").toLowerCase()} for this kind of plan`), 400);
          return r;
        }}
      >
        <CategoryPick saved={p.savedCategories} signedIn={p.signedIn} initial={p.category} />
      </TextSheet>
      <TextSheet open={sheet === "description"} onClose={close} title="Description" name="description" save={p.actions.setDescription}>
        <DescriptionField initial={p.description ?? ""} />
      </TextSheet>
      <TextSheet
        open={sheet === "when"}
        onClose={close}
        title="When"
        name="starts_at"
        extra={
          p.askWhenHref ? (
            <Button.Root asChild variant="neutral" mode="ghost" size="small">
              <a href={p.askWhenHref}>
                <i className="ri-calendar-schedule-line db-icon" aria-hidden="true" />
                Not sure which day? Ask the crew
              </a>
            </Button.Root>
          ) : null
        }
        save={p.actions.setWhen}
      >
        <DateTimeField name="starts_at" label="Day and time" defaultValue={p.whenInput} hint="Sydney and Melbourne time." />
      </TextSheet>
      <TextSheet
        open={sheet === "duration"}
        onClose={close}
        title="How long?"
        body="Optional. It goes on the plan and in everyone's calendar."
        name="duration_mins"
        save={(v) => p.actions.setDuration(v ? Number(v) : null)}
      >
        <HowLongField start={p.whenInput ? p.whenInput.slice(11, 16) : null} initial={p.duration} />
      </TextSheet>
      <TextSheet
        open={sheet === "deadline"}
        onClose={close}
        title="Vote closes"
        body="The top pick locks in then. Dibby gives everyone a heads-up in the last hour."
        name="vote_deadline"
        save={p.actions.setVoteDeadline}
      >
        <DateTimeField name="vote_deadline" label="Closes at" defaultValue={p.deadlineInput} required />
      </TextSheet>
      <TextSheet
        open={sheet === "spots"}
        onClose={close}
        title="Spots"
        body={`${p.going} going now, plus-ones included.`}
        name="capacity"
        save={(v) => p.actions.setCapacity(v === "" ? null : Number(v))}
      >
        <SpotsField capacity={p.capacity} going={p.going} />
      </TextSheet>

      <Modal.Root open={sheet === "where"} onOpenChange={(o) => !o && close()}>
        <Modal.Content>
          <Modal.Header title="Where" />
          <Modal.Body>
            <div className="db-stack">
              <PlaceSection
                bare
                status={p.status}
                venue={p.venue}
                area={p.area}
                optionCount={p.optionCount}
                setPlace={p.actions.setPlace}
                openVote={p.actions.openVote}
              />
              {voting && <AreaField area={p.area} save={p.actions.setArea} />}
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Modal.Close asChild>
              <Button.Root variant="neutral" mode="lighter" size="large" block>
                Done
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>

      <Modal.Root open={sheet === "scene"} onOpenChange={(o) => !o && close()}>
        <Modal.Content>
          <Modal.Header title="Scene" description="The picture on the plan page. It fills up as people say they're in." />
          <Modal.Body>
            <ScenePick value={p.scene} category={p.category} title={p.title} startsAt={p.startsAt} going={p.going} save={p.actions.setScene} />
          </Modal.Body>
          <Modal.Footer>
            <Modal.Close asChild>
              <Button.Root variant="neutral" mode="lighter" size="large" block>
                Done
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>

      <Modal.Root open={sheet === "vibe"} onOpenChange={(o) => !o && close()}>
        <Modal.Content>
          <Modal.Header title="How Dibby talks" />
          <Modal.Body>
            <div className="db-stack">
              <p className="paragraph-sm muted">Changes how Dibby sounds on this plan, straight away, including reminders already in the chat.</p>
              <VibePick value={p.vibe} onChange={p.actions.setVibe} />
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Modal.Close asChild>
              <Button.Root variant="neutral" mode="lighter" size="large" block>
                Done
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>

      <Modal.Root open={sheet === "volume"} onOpenChange={(o) => !o && close()}>
        <Modal.Content>
          <Modal.Header title="How chatty is Dibby?" />
          <Modal.Body>
            <VolumePick value={p.volume} save={p.actions.setVolume} />
          </Modal.Body>
          <Modal.Footer>
            <Modal.Close asChild>
              <Button.Root variant="neutral" mode="lighter" size="large" block>
                Done
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>

      {p.actions.remove && <DeleteSheet open={sheet === "delete"} onClose={close} remove={p.actions.remove} />}

      <Modal.Root open={sheet === "cancel"} onOpenChange={(o) => !o && close()}>
        <Modal.Content>
          <Modal.Header title="Call it off?" />
          <Modal.Body>The plan stays up, marked as called off, so nobody&rsquo;s left wondering. This can&rsquo;t be undone.</Modal.Body>
          <Modal.Footer>
            <form action={p.actions.cancel} className="contents">
              <Button.Root variant="error" size="large" block>
                Yep, call it off
              </Button.Root>
            </form>
            <Modal.Close asChild>
              <Button.Root variant="neutral" mode="lighter" size="large" block>
                Keep it on
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}

/** Delete a plan that's yours alone, after a check. Then home. */
function DeleteSheet({ open, onClose, remove }: { open: boolean; onClose: () => void; remove: () => Promise<{ error?: string }> }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Modal.Root open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <Modal.Content>
        <Modal.Header title="Delete this plan?" />
        <Modal.Body>It&rsquo;s gone for good, with its vote and chat, and the link stops working. Nobody else has joined, so nobody loses it.</Modal.Body>
        <Modal.Footer>
          <Button.Root
            variant="error"
            size="large"
            block
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await remove();
                if (r.error) return void toast.error(r.error);
                toast.success("Deleted");
                router.push("/");
              })
            }
          >
            Yep, delete it
          </Button.Root>
          <Modal.Close asChild>
            <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending}>
              Keep it
            </Button.Root>
          </Modal.Close>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}

export function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = `group-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section className="edit-plan__group" aria-labelledby={id}>
      <h2 id={id} className="subheading-sm eyebrow">
        {label}
      </h2>
      <div className="db-card edit-plan__list">{children}</div>
    </section>
  );
}

export function Row({ label, value, onOpen }: { label: string; value: string; onOpen: () => void }) {
  return (
    <button type="button" className="edit-plan__row" onClick={onOpen}>
      <span className="label-md">{label}</span>
      <span className="edit-plan__value paragraph-sm">{value}</span>
      <i className="ri-arrow-right-s-line db-icon" aria-hidden="true" />
    </button>
  );
}

/** Plus-ones flips straight from the list: there's nothing else to set. */
function PlusOnesRow({ on, save }: { on: boolean; save: (on: boolean) => Promise<Result> }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(on);
  return (
    <label className="edit-plan__row edit-plan__row--extra">
      <span className="edit-plan__extra">
        <span className="label-md block">Plus-ones</span>
        <span className="paragraph-xs muted block">
          {shown
            ? "People who are in can bring someone. Their guest takes a spot, and they cover the guest's share of bills."
            : "Off: nobody new can bring someone. Anyone already bringing a +1 keeps them."}
        </span>
      </span>
      <Switch.Root
        checked={shown}
        disabled={pending}
        aria-label="Plus-ones welcome"
        onCheckedChange={(v: boolean) =>
          start(async () => {
            setShown(v);
            const r = await save(v);
            if (r.error) toast.error(r.error);
          })
        }
      />
    </label>
  );
}

/** Picks per person flips straight from the list, like plus-ones. */
function MultiVoteRow({ on, save }: { on: boolean; save: (on: boolean) => Promise<Result> }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(on);
  return (
    <label className="edit-plan__row edit-plan__row--extra">
      <span className="edit-plan__extra">
        <span className="label-md block">Up to {MULTI_VOTES} picks each</span>
        <span className="paragraph-xs muted block">
          {shown
            ? `Everyone can vote for up to ${MULTI_VOTES} places, always one fewer than there are, so nobody ticks the lot. Most votes wins.`
            : "Off: one pick each. Switching off keeps everyone's latest pick."}
        </span>
      </span>
      <Switch.Root
        checked={shown}
        disabled={pending}
        aria-label={`Up to ${MULTI_VOTES} picks each`}
        onCheckedChange={(v: boolean) =>
          start(async () => {
            setShown(v);
            const r = await save(v);
            if (r.error) toast.error(r.error);
          })
        }
      />
    </label>
  );
}

export function ExtraRow({ label, hint, on, save }: { label: string; hint: string; on: boolean; save: (on: boolean) => Promise<Result> }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(on);
  return (
    <label className="edit-plan__row edit-plan__row--extra">
      <span className="edit-plan__extra">
        <span className="label-md block">{label}</span>
        <span className="paragraph-xs muted block">{hint}</span>
      </span>
      <Switch.Root
        checked={shown}
        disabled={pending}
        onCheckedChange={(v: boolean) =>
          start(async () => {
            setShown(v);
            const r = await save(v);
            if (r.error) toast.error(r.error);
          })
        }
      />
    </label>
  );
}

/** One field in a sheet. Saves on Done; stays open with the reason if it can't. */
export function TextSheet({
  open,
  onClose,
  title,
  body,
  extra,
  field,
  name = field?.name ?? "",
  save,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body?: string;
  /** Shown under the field, e.g. another way to set it. */
  extra?: ReactNode;
  /** A plain text field, or pass `name` and your own input as children. */
  field?: Parameters<typeof Field>[0];
  name?: string;
  save: (v: string) => Promise<Result>;
  children?: ReactNode;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Modal.Root
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setError(undefined);
          onClose();
        }
      }}
    >
      <Modal.Content>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            const v = String(new FormData(e.currentTarget).get(name) ?? "");
            start(async () => {
              const r = await save(v);
              if (r.error) setError(r.error);
              else {
                setError(undefined);
                onClose();
                toast.success("Saved");
              }
            });
          }}
        >
          <Modal.Header title={title} />
          <Modal.Body>
            <div className="db-stack">
              {body && <p className="paragraph-sm muted">{body}</p>}
              <div key={String(open)} className="contents">{field ? <Field {...field} /> : children}</div>
              <FormError error={error} />
              {extra}
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button.Root size="large" block disabled={pending}>
              {pending ? "Saving…" : "Done"}
            </Button.Root>
            <Modal.Close asChild>
              <Button.Root type="button" variant="neutral" mode="lighter" size="large" block>
                Cancel
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </form>
      </Modal.Content>
    </Modal.Root>
  );
}

/** The rough area for a vote, under the place controls in the Where sheet. */
function AreaField({ area, save }: { area: string | null; save: (v: string) => Promise<Result> }) {
  const [pending, start] = useTransition();
  return (
    <form
      className="db-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const v = String(new FormData(e.currentTarget).get("area") ?? "");
        start(async () => {
          const r = await save(v);
          if (r.error) toast.error(r.error);
          else toast.success("Saved");
        });
      }}
    >
      <Field label="Around where?" name="area" defaultValue={area ?? ""} icon="ri-map-pin-line" maxLength={80} autoComplete="off" hint="Dibby and the map search around here." />
      <Button.Root variant="neutral" mode="lighter" block disabled={pending}>
        {pending ? "Saving…" : "Save area"}
      </Button.Root>
    </form>
  );
}

/** Quiet, normal or loud, each with what it means. Saves on tap. */
function VolumePick({ value, save }: { value: DibbyVolume; save: (v: DibbyVolume) => Promise<void> }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  return (
    <div className="edit-plan__choices" role="radiogroup" aria-label="How chatty is Dibby?" aria-busy={pending}>
      {(["quiet", "normal", "loud"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={shown === v}
          className="edit-plan__choice"
          onClick={() =>
            start(async () => {
              setShown(v);
              await save(v);
            })
          }
        >
          <span className="label-md">{VOLUME[v].label}</span>
          <span className="paragraph-sm muted">{VOLUME[v].hint}</span>
        </button>
      ))}
    </div>
  );
}

function DescriptionField({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  return (
    <div className="flex flex-col gap-2">
      <Label.Root htmlFor="edit-description">Description</Label.Root>
      <Textarea.Root
        id="edit-description"
        name="description"
        placeholder="What to bring, where to meet, dress code…"
        maxLength={DESCRIPTION_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
      >
        <Textarea.CharCounter current={text.length} max={DESCRIPTION_MAX} />
      </Textarea.Root>
      <p className="paragraph-xs muted">Anyone with the link sees this. Clear it to take it off.</p>
    </div>
  );
}

/**
 * Open by default: anyone with the link can say they're in. Closing it sets a limit; past that,
 * people go on a waitlist and move up, first on, first off, as spots open.
 * The number field only sends a value while the plan is closed, so an empty value means open.
 */
function SpotsField({ capacity, going }: { capacity: number | null; going: number }) {
  const [closed, setClosed] = useState(capacity !== null);
  return (
    <div className="db-stack">
      <label className="flex items-center gap-3">
        <span className="flex-1">
          <span className="label-md block">Cap the numbers</span>
          <span className="paragraph-xs muted block">
            {closed
              ? "Once it’s full, anyone else who’s in goes on a waitlist. When someone drops out, the first person waiting gets their spot, and the chat hears about it."
              : "Off: no limit, everyone who’s keen is in. Turn it on for a booking, a car or a table with a set number of seats."}
          </span>
        </span>
        <Switch.Root checked={closed} onCheckedChange={(v: boolean) => setClosed(v)} aria-label="Cap the numbers" />
      </label>
      {closed && (
        <Field
          label="How many spots"
          name="capacity"
          type="number"
          inputMode="numeric"
          min={Math.max(MIN_SPOTS, going)}
          max={MAX_SPOTS}
          defaultValue={String(capacity ?? Math.max(going, 10))}
          hint={going >= MIN_SPOTS ? `At least ${going}, since ${going} are already going. Nobody gets bumped.` : `Anywhere from ${MIN_SPOTS} to ${MAX_SPOTS}.`}
          required
        />
      )}
    </div>
  );
}
