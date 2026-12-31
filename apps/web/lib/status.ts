import type { Plan } from "@dibs/shared/types";
import { planOver } from "@dibs/shared/scenes";
import { formatShort } from "./time";

/** The status chip for a plan: same words and colours on Your plans and a called-off plan's page (other plan pages say it on the lit info card). */
export function planStatus(plan: Plan): { label: string; tone: "warning" | "success" | "primary" | "faded"; icon: string } {
  switch (plan.status) {
    case "voting":
      return { label: plan.vote_deadline ? `Voting · closes ${formatShort(plan.vote_deadline)}` : "Voting", tone: "warning", icon: "ri-time-line" };
    case "locked":
      // It's been, and nobody's wrapped it up yet.
      if (planOver(plan.starts_at, undefined, plan.duration_mins)) return { label: "Done", tone: "faded", icon: "ri-check-line" };
      return { label: "Locked in", tone: "success", icon: "ri-lock-2-line" };
    case "wrapped":
      return { label: "Wrapped", tone: "primary", icon: "ri-flag-line" };
    default:
      return { label: "Called off", tone: "faded", icon: "ri-close-line" };
  }
}
