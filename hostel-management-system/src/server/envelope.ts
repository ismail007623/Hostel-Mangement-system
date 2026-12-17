import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Every API endpoint returns the Xeven envelope, exactly as the
// FastAPI backend did: { succeed, status, message, data }.
// Real errors are logged on the server only; the frontend always
// receives a safe, generic message.

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(status: number, message: string, data: unknown = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export function ok<T>(data: T, message = "OK", status = 200): NextResponse {
  return NextResponse.json({ succeed: true, status, message, data }, { status });
}

export function fail(status: number, message: string, data: unknown = null): NextResponse {
  return NextResponse.json({ succeed: false, status, message, data }, { status });
}

/**
 * Wrap a route handler so ApiError / ZodError / unknown errors all
 * become the standard envelope. ValueError-style business messages in
 * the Python services were returned as-is with a 400; services here
 * throw ApiError(400, message) for the same behaviour.
 */
export function handle(
  fn: (req: Request, ctx: { params: Record<string, string> }) => Promise<NextResponse>,
) {
  return async (
    req: Request,
    ctx: { params: Record<string, string> },
  ): Promise<NextResponse> => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, err.message, err.data);
      }
      if (err instanceof ZodError) {
        console.error("Validation failed:", err.issues);
        return fail(422, "Invalid data, please check fields", {
          errors: err.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
      }
      console.error("Unhandled API error:", err);
      return fail(500, "Something went wrong, please try again");
    }
  };
}

/** Parse and validate a JSON body with a Zod schema (422 on failure). */
export async function parseBody<T>(
  req: Request,
  schema: { parse: (value: unknown) => T },
): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(422, "Invalid data, please check fields", { errors: [] });
  }
  return schema.parse(body ?? {});
}
