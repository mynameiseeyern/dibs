import type { PlanView } from "@/lib/viewer";
import { kitDetailFor } from "@/lib/plan-kit-view";
import { claimBringItem } from "./kit-actions";
import { BringList } from "./BringList";

/**
 * The plan's kit on its page (P-ARV-7), for people on the plan: the kind's details (meeting point,
 * dress code, tickets…), the private note for people going (ARV-154) and the bring list (ARV-153).
 * Nothing here for anyone who hasn't joined: the private note and the list stay with the plan.
 */
export async function KitSection({ view }: { view: PlanView }) {
  const kit = await kitDetailFor(view);
  if (!kit) return null;
  const hasNote = kit.private_note || kit.private_note_hidden;
  const hasList = kit.features_on.includes("bring_list") || kit.bring.length > 0;
  if (!kit.details.length && !hasNote && !hasList) return null;
  const slug = view.plan.slug;

  return (
    <section className="section db-card" aria-labelledby="kit-h">
      <h2 id="kit-h" className="sr-only">
        Details
      </h2>
      {kit.details.length > 0 && (
        <dl className="kit-facts">
          {kit.details.map((d) => (
            <div key={d.id} className="kit-fact paragraph-sm">
              <dt>
                <i className={`${d.icon} db-icon`} aria-hidden="true" /> {d.label}
              </dt>
              <dd>
                {d.id === "tickets" ? (
                  <a href={d.value} target="_blank" rel="noopener noreferrer nofollow" className="underline">
                    Get tickets
                  </a>
                ) : (
                  d.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {kit.private_note ? (
        <div className="db-stack">
          <span className="label-sm">
            <i className="ri-lock-2-line db-icon" aria-hidden="true" /> Private details
          </span>
          <p className="paragraph-sm kit-note">{kit.private_note}</p>
          <p className="paragraph-xs muted">Only people going can see this.</p>
        </div>
      ) : kit.private_note_hidden ? (
        <p className="paragraph-sm muted">
          <i className="ri-lock-2-line db-icon" aria-hidden="true" /> There are private details, like where to buzz. Say you&rsquo;re going to see them.
        </p>
      ) : null}
      {hasList && (
        <BringList
          items={kit.bring}
          canClaim={kit.can_claim}
          isHost={kit.is_host}
          editHref={`/p/${slug}/manage`}
          claim={claimBringItem.bind(null, slug)}
        />
      )}
    </section>
  );
}
