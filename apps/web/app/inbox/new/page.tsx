import { Wordmark } from "@/components/Logo";
import { currentOrganiser } from "@/lib/auth";
import { TEAM_NAME } from "@/lib/inbox-ops";
import { SignedOut } from "../SignedOut";
import { NewFeedbackForm } from "./NewFeedbackForm";

export const metadata = { title: "Send feedback" };
export const dynamic = "force-dynamic";

export default async function NewFeedback({
  searchParams,
}: {
  searchParams: Promise<{ update?: string; title?: string; from?: string }>;
}) {
  const q = await searchParams;
  const me = await currentOrganiser();
  if (!me) return <SignedOut next="/inbox/new" />;
  const update = q.update?.slice(0, 120);
  return (
    <main
      className="page"
      style={{ paddingBottom: "calc(var(--space-16) + 56px)" }}
    >
      <header className="topbar">
        <Wordmark href="/home" />
        <a className="label-sm muted" href="/inbox">
          <i className="ri-close-line db-icon" aria-hidden="true" /> Cancel
        </a>
      </header>
      <section className="section db-stack">
        <h1 className="title-h3">
          {update ? "Reply to the update" : "Send feedback"}
        </h1>
        <p className="muted">
          {update && q.title
            ? `About “${q.title.slice(0, 80)}”.`
            : `A bug, an idea, anything. ${TEAM_NAME} reads every one and replies here.`}
        </p>
      </section>
      <section className="section">
        <NewFeedbackForm update={update} from={q.from?.slice(0, 60)} />
      </section>
    </main>
  );
}
