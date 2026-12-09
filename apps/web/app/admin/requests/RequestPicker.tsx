import Link from "next/link";
import * as Button from "@/components/ui/button";
import { consoleStore, REQUEST_STATUS_LABEL } from "@/lib/console-store";
import { linkThread } from "./actions";

/** On an inbox thread: which feature request it's asking for, and a picker to change that. */
export async function RequestPicker({ threadId }: { threadId: string }) {
  const [current, requests] = await Promise.all([consoleStore.threadRequest(threadId).catch(() => null), consoleStore.listRequests().catch(() => null)]);
  if (requests === null) return null; // Migration 0035 not run yet.
  const linked = current ? requests.find((r) => r.id === current) : null;
  const pickable = requests.filter((r) => r.id === current || (r.status !== "shipped" && r.status !== "not_doing"));
  return (
    <section className="db-card section">
      <h2 className="label-lg">Feature request</h2>
      {linked && (
        <p className="paragraph-sm">
          <Link href={`/admin/requests/${linked.id}`} className="label-sm">
            {linked.title}
          </Link>{" "}
          <span className="muted">· {REQUEST_STATUS_LABEL[linked.status]}</span>
        </p>
      )}
      <form action={linkThread.bind(null, threadId)} className="flex flex-wrap items-center gap-2">
        <select name="request_id" className="paragraph-sm" aria-label="Feature request" defaultValue={current ?? ""}>
          <option value="">Not a request</option>
          <option value="new">New request from this thread</option>
          {pickable.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
        <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
          Save
        </Button.Root>
      </form>
    </section>
  );
}
