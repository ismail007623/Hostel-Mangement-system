import { NextResponse } from "next/server";
import { fail } from "./envelope";

// Catch-all dispatcher: Vercel Hobby allows only 12 serverless
// functions, but the API has 75 route files. Handlers now live in
// src/server/handlers/<group>/ (code unchanged) and five catch-all
// route files dispatch to them, so URLs stay identical while the
// deployment uses 5 functions instead of 75.

export type RouteHandler = (
  req: Request,
  ctx: { params: Record<string, string> },
) => Promise<NextResponse>;

export interface RouteEntry {
  /** Path segments after the group prefix; "[name]" = dynamic param. */
  pattern: string[];
  handlers: Partial<Record<string, RouteHandler>>;
}

function matchPattern(
  pattern: string[],
  segments: string[],
): Record<string, string> | null {
  if (pattern.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const p = pattern[i];
    if (p.startsWith("[") && p.endsWith("]")) {
      params[p.slice(1, -1)] = segments[i];
    } else if (p !== segments[i]) {
      return null;
    }
  }
  return params;
}

/** Static segments win over dynamic ones (e.g. /residents/export). */
function specificity(pattern: string[]): number {
  return pattern.reduce((n, s) => n + (s.startsWith("[") ? 0 : 1), 0);
}

export function findRoute(
  routes: RouteEntry[],
  segments: string[],
): { entry: RouteEntry; params: Record<string, string> } | null {
  let best: { entry: RouteEntry; params: Record<string, string> } | null = null;
  for (const entry of routes) {
    const params = matchPattern(entry.pattern, segments);
    if (!params) continue;
    if (!best || specificity(entry.pattern) > specificity(best.entry.pattern)) {
      best = { entry, params };
    }
  }
  return best;
}

export async function dispatch(
  routes: RouteEntry[],
  req: Request,
  segments: string[],
): Promise<NextResponse> {
  const found = findRoute(routes, segments);
  if (!found) return fail(404, "Not Found");
  const handler = found.entry.handlers[req.method];
  if (!handler) return fail(405, "Method Not Allowed");
  return handler(req, { params: found.params });
}

/** Build the GET/POST/... exports for a catch-all route file. */
export function dispatcherExports(
  routes: RouteEntry[],
  before?: (req: Request, segments: string[]) => Promise<NextResponse | null>,
) {
  const run = async (
    req: Request,
    ctx: { params: { path?: string[] } },
  ): Promise<NextResponse> => {
    const segments = (ctx.params.path ?? []).map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
    if (before) {
      const blocked = await before(req, segments);
      if (blocked) return blocked;
    }
    return dispatch(routes, req, segments);
  };
  return { GET: run, POST: run, PUT: run, PATCH: run, DELETE: run };
}
