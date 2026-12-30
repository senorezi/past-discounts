import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";

// The data changes once a day, so browsers (and Cloudflare, with a cache rule) may reuse a response for 5 minutes.
export const CACHE_CONTROL = "public, max-age=300";

/** Thrown by a route when what was asked for doesn't exist; becomes a 404 with this message. */
export class NotFoundError extends Error {}

/**
 * Runs a route's work and turns the result into a response:
 * - success: 200 JSON, cacheable
 * - bad input (ZodError): 400 with what to fix
 * - NotFoundError: 404 with its message
 * - Next.js's own signals (such as "this route can't be prerendered"): rethrown for Next.js to handle
 * - anything else: 500 with a generic message; the details go to the server log only,
 *   because error messages can include file paths and SQL.
 */
export async function respond(work: () => Promise<unknown>): Promise<Response> {
  try {
    // Awaited here, inside the try: a promise returned as it is would skip the handling below.
    return Response.json(await work(), { headers: { "Cache-Control": CACHE_CONTROL } });
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof ZodError) {
      return Response.json({ error: err.issues.map((i) => i.message).join(" ") }, { status: 400 });
    }
    if (err instanceof NotFoundError) {
      return Response.json({ error: err.message }, { status: 404 });
    }
    console.error(err);
    return Response.json({ error: "Something went wrong. Please try again later." }, { status: 500 });
  }
}
