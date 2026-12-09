"use client";

// The message box for the web inbox: text, up to three screenshots, Send. Screenshots upload one
// at a time to /inbox/shot as they're picked, and the message carries their paths.

import { useActionState, useEffect, useRef, useState } from "react";
import { MAX_BODY, MAX_PHOTOS, MAX_SHOT_BYTES } from "@dibs/shared/inbox";
import * as Button from "@/components/ui/button";
import * as Textarea from "@/components/ui/textarea";
import type { FormResult } from "./actions";

type Shot = { key: string; preview: string; path?: string; error?: string };

export function Composer({
  action,
  placeholder,
  submitLabel,
  pinned,
  children,
}: {
  action: (prev: FormResult, form: FormData) => Promise<FormResult>;
  placeholder: string;
  submitLabel: string;
  /** Main action pinned at the bottom (new feedback) or inline under the thread (reply). */
  pinned?: boolean;
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [body, setBody] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // A reply went through: clear the box for the next one.
  useEffect(() => {
    if (!state.ok) return;
    setBody("");
    setShots((s) => {
      s.forEach((x) => URL.revokeObjectURL(x.preview));
      return [];
    });
  }, [state.ok]);

  async function pick(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - shots.length;
    for (const file of Array.from(files).slice(0, room)) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      const preview = URL.createObjectURL(file);
      if (file.size > MAX_SHOT_BYTES) {
        setShots((s) => [...s, { key, preview, error: "Too big" }]);
        continue;
      }
      setShots((s) => [...s, { key, preview }]);
      const fd = new FormData();
      fd.set("photo", file);
      const res = await fetch("/inbox/shot", {
        method: "POST",
        body: fd,
      }).catch(() => null);
      const json = (await res?.json().catch(() => null)) as {
        path?: string;
        error?: string;
      } | null;
      setShots((s) =>
        s.map((x) =>
          x.key === key
            ? {
                ...x,
                path: json?.path,
                error: json?.path
                  ? undefined
                  : (json?.error ?? "Didn't upload"),
              }
            : x,
        ),
      );
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  function remove(key: string) {
    setShots((s) => {
      const gone = s.find((x) => x.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return s.filter((x) => x.key !== key);
    });
  }

  const uploading = shots.some((s) => !s.path && !s.error);
  const paths = shots.flatMap((s) => (s.path ? [s.path] : []));
  const send = (
    <Button.Root
      type="submit"
      size={pinned ? "large" : "medium"}
      block={pinned}
      disabled={pending || uploading || !body.trim()}
    >
      {pending ? "Sending…" : uploading ? "Uploading…" : submitLabel}
    </Button.Root>
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {children}
      <input type="hidden" name="photos" value={JSON.stringify(paths)} />
      <label className="sr-only" htmlFor="inbox-body">
        Message
      </label>
      <Textarea.Root
        id="inbox-body"
        name="body"
        rows={pinned ? 6 : 3}
        maxLength={MAX_BODY}
        placeholder={placeholder}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        required
      >
        {body.length > MAX_BODY - 200 && (
          <Textarea.CharCounter current={body.length} max={MAX_BODY} />
        )}
      </Textarea.Root>

      <div className="flex flex-wrap items-center gap-2">
        {shots.map((s) => (
          <div key={s.key} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a picked file */}
            <img
              src={s.preview}
              alt="Screenshot you picked"
              className="size-16 rounded-lg object-cover"
              style={{ opacity: s.path ? 1 : 0.5 }}
            />
            {s.error && (
              <span className="label-xs absolute inset-x-0 bottom-0 rounded-b-lg bg-error-base px-1 text-center text-static-white">
                {s.error}
              </span>
            )}
            <button
              type="button"
              onClick={() => remove(s.key)}
              aria-label="Remove screenshot"
              className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-bg-strong-950 text-static-white"
            >
              <i className="ri-close-line" aria-hidden="true" />
            </button>
          </div>
        ))}
        {shots.length < MAX_PHOTOS && (
          <label className="label-sm flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-text-sub-600 hover:bg-bg-weak-50">
            <i className="ri-image-add-line db-icon" aria-hidden="true" />
            {shots.length ? "Add another" : "Add a screenshot"}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg"
              multiple
              className="sr-only"
              onChange={(e) => pick(e.target.files)}
            />
          </label>
        )}
      </div>

      {state.error && (
        <p className="paragraph-sm text-error-base" role="alert">
          {state.error}
        </p>
      )}
      {pinned ? (
        <div className="dock">
          <div className="dock__inner">{send}</div>
        </div>
      ) : (
        <div className="flex justify-end">{send}</div>
      )}
    </form>
  );
}
