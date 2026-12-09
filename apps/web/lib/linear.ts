import "server-only";

/**
 * Makes a Linear issue from a feature request in /admin/requests. Needs LINEAR_API_KEY (a personal
 * API key from Linear's settings). Issues go to LINEAR_TEAM_ID, the Arvo team by default, and into
 * LINEAR_PROJECT_ID when that's set (a project's UUID, not its P-ARV-1 key).
 */

const ARVO_TEAM = "cd397923-1406-4505-b5b7-ea3e3dc4c059";

export const linearReady = () => Boolean(process.env.LINEAR_API_KEY);

/** "ARV-140" from a Linear issue URL, for requests linked by pasting a link. */
export function linearKeyFrom(url: string): string | null {
  return url.match(/linear\.app\/[^/]+\/issue\/([A-Z]+-\d+)/i)?.[1]?.toUpperCase() ?? null;
}

export async function createLinearIssue(title: string, description: string): Promise<{ key: string; url: string }> {
  const key = process.env.LINEAR_API_KEY;
  if (!key) throw new Error("Set LINEAR_API_KEY to make Linear issues from here.");
  const input: Record<string, string> = { teamId: process.env.LINEAR_TEAM_ID || ARVO_TEAM, title, description };
  if (process.env.LINEAR_PROJECT_ID) input.projectId = process.env.LINEAR_PROJECT_ID;
  const res = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: { Authorization: key, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: "mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { identifier url } } }",
      variables: { input },
    }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    data?: { issueCreate?: { success: boolean; issue?: { identifier: string; url: string } } };
    errors?: { message: string }[];
  };
  const issue = body.data?.issueCreate?.issue;
  if (!res.ok || !issue) throw new Error(`Linear: ${body.errors?.[0]?.message ?? res.status}`);
  return { key: issue.identifier, url: issue.url };
}
