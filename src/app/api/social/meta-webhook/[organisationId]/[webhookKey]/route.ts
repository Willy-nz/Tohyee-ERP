import { json, route } from "@/lib/api/http";
import { receiveSocialWebhook, verifySocialWebhook } from "@/lib/social/service";

type Context = { params: Promise<{ organisationId: string; webhookKey: string }> };

/** Meta's message webhooks are small; anything bigger is refused before it's read in full. */
const MAX_BODY_BYTES = 1024 * 1024;

/**
 * Where Meta sends an organisation's Instagram and Page messages (SM4,
 * SM5). Without a signed-in user: GET is Meta checking the address (the
 * verify token is the address's own key), and POST is checked against the
 * Meta app's secret over the raw body before anything is read or kept.
 */
export const GET = route<Context>(async (request, context) => {
  const { organisationId, webhookKey } = await context.params;
  const outcome = await verifySocialWebhook(organisationId, webhookKey, new URL(request.url).searchParams);
  return new Response(outcome.body, { status: outcome.status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
});

export const POST = route<Context>(async (request, context) => {
  const { organisationId, webhookKey } = await context.params;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return json({ error: "Too large." }, { status: 413 });
  const rawBody = await readLimited(request, MAX_BODY_BYTES);
  if (rawBody === null) return json({ error: "Too large." }, { status: 413 });
  const outcome = await receiveSocialWebhook(organisationId, webhookKey, request.headers, rawBody);
  return json({ message: outcome.body }, { status: outcome.status });
});

/** The body, given up on once it's over `limit` (null), so a chunked body can't fill memory before it's checked. */
async function readLimited(request: Request, limit: number): Promise<Buffer | null> {
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}
