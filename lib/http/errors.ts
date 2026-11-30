import { log } from "@/lib/log";

// An error that is safe to show to the caller. Anything else becomes a
// generic 500 so stack traces, SQL and patient data never leave the server.
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly publicMessage: string,
    readonly details?: ReadonlyArray<{ path: string; message: string }>,
    readonly headers?: Record<string, string>,
  ) {
    super(publicMessage);
    this.name = "HttpError";
  }
}

export const GENERIC_ERROR = "Something went wrong. Please try again.";

export function newRequestId(): string {
  return crypto.randomUUID();
}

export function errorResponse(err: unknown, requestId: string): Response {
  if (err instanceof HttpError) {
    const body: Record<string, unknown> = { error: err.publicMessage, requestId };
    if (err.details?.length) body.details = err.details;
    return Response.json(body, { status: err.status, headers: { "x-request-id": requestId, ...err.headers } });
  }
  log.error("unhandled_error", {
    requestId,
    name: err instanceof Error ? err.name : typeof err,
    message: err instanceof Error ? err.message : "",
  });
  return Response.json({ error: GENERIC_ERROR, requestId }, { status: 500, headers: { "x-request-id": requestId } });
}

export type RouteContext = { requestId: string };

// Wraps a route handler: gives it a requestId, and turns any throw into a
// `{ error, requestId }` JSON response.
export function withRoute<Ctx>(
  handler: (req: Request, ctx: Ctx, route: RouteContext) => Promise<Response>,
): (req: Request, ctx: Ctx) => Promise<Response> {
  return async (req, ctx) => {
    const requestId = newRequestId();
    try {
      const res = await handler(req, ctx, { requestId });
      res.headers.set("x-request-id", requestId);
      return res;
    } catch (err) {
      return errorResponse(err, requestId);
    }
  };
}
