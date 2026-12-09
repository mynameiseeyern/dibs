import "server-only";
import { cleanRead, type ReadReceipt } from "@dibs/shared/receipts";

/**
 * Reads a receipt photo into items with Claude Haiku (ARV-33). Only the photo goes, nothing about
 * the plan or the people in it, and only after the payer's said OK to the AI. What comes back is
 * cleaned (cleanRead) and the payer checks it before anyone taps. Null if it couldn't be read.
 */

const MODEL = process.env.DIBBY_MODEL ?? "claude-haiku-5-5";
const TIMEOUT_MS = 30_000;

const TOOL = {
  name: "record_receipt",
  description: "Record the line items and total printed on a receipt.",
  input_schema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        description: "Each line item as printed, in order. Leave out subtotals, tax, surcharges, tips, discounts, payments and change.",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "The item as printed, tidied up (e.g. 'Pad thai')." },
            quantity: { type: "integer", description: "How many, if more than one." },
            price: { type: "number", description: "The line's total in dollars (quantity × unit price), e.g. 24.5." },
          },
          required: ["name", "price"],
        },
      },
      total: { type: "number", description: "The final total paid, in dollars, including any tax, surcharge or tip. Omit if you can't see it." },
      readable: { type: "boolean", description: "False if this isn't a receipt or can't be read." },
    },
    required: ["items", "readable"],
  },
};

export async function readReceipt(jpeg: Uint8Array): Promise<ReadReceipt | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com"}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000,
        system: "You read receipts from Australian restaurants, bars and shops. Record exactly what's printed. Never make up items or prices.",
        tools: [TOOL],
        tool_choice: { type: "tool", name: TOOL.name },
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(jpeg).toString("base64") } },
              { type: "text", text: "Record this receipt's line items and total." },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Claude ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { content: { type: string; name?: string; input?: { readable?: boolean } }[] };
    const call = body.content.find((b) => b.type === "tool_use" && b.name === TOOL.name);
    if (!call?.input || call.input.readable === false) return null;
    const read = cleanRead(call.input);
    return read.items.length ? read : null;
  } catch (e) {
    console.warn("[receipt] couldn't read", e);
    return null;
  }
}
