"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import * as Button from "@/components/ui/button";
import { attachMedia, mediaUploadTarget } from "./actions";

/**
 * Adds photos and videos to a post. Files go from the browser straight into the private `social`
 * bucket through a one-off signed URL: Vercel functions can't take a 50 MB Reel.
 */
export function MediaUpload({ postId, disabled }: { postId: string; disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) {
      setError("Uploads need Supabase set up.");
      return;
    }
    const storage = createClient(url, anon, { auth: { persistSession: false } }).storage.from("social");
    for (const [i, file] of [...files].entries()) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      const target = await mediaUploadTarget(postId, file.name, file.type, file.size);
      if ("error" in target) {
        setError(`${file.name}: ${target.error}`);
        break;
      }
      const { error: upErr } = await storage.uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
      if (upErr) {
        setError(`${file.name}: ${upErr.message}`);
        break;
      }
      await attachMedia(postId, target.path, file.type);
    }
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="admin-form">
      <label>
        <input type="file" accept="image/jpeg,video/mp4,video/quicktime" multiple hidden disabled={disabled || Boolean(busy)} onChange={(e) => {
            const input = e.currentTarget;
            void upload(input.files).finally(() => (input.value = ""));
          }} />
        <Button.Root asChild variant="neutral" mode="stroke" size="small" disabled={disabled || Boolean(busy)}>
          <span>
            <Button.Icon as="i" className="ri-upload-2-line" />
            {busy ?? "Add photos or videos"}
          </span>
        </Button.Root>
      </label>
      <span className="paragraph-xs muted">JPEG photos, MP4 or MOV videos, 50 MB each. One video is a Reel; two or more files make a carousel.</span>
      {error && (
        <span className="paragraph-xs admin-alert" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
