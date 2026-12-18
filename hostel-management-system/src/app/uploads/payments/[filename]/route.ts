// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import path from "path";
import { NextResponse } from "next/server";
import { readUpload, verifyProofSignature } from "@/server/files";

// Payment proofs are NOT served as public static files. A proof is
// only reachable through a short-lived signed URL (see
// signedProofUrl in src/server/files.ts), issued by the payment APIs
// to the admin or to the resident who owns the payment. Unsigned,
// expired or tampered links get a 404. The file itself comes from
// Supabase Storage on Vercel, or local disk in development.

export async function GET(
  req: Request,
  ctx: { params: { filename: string } },
): Promise<NextResponse> {
  const filename = decodeURIComponent(ctx.params.filename);
  const url = new URL(req.url);
  const sig = url.searchParams.get("sig") ?? "";
  const exp = Number(url.searchParams.get("exp") ?? 0);

  const safeName = path.basename(filename);
  if (safeName !== filename || !verifyProofSignature(safeName, sig, exp)) {
    return NextResponse.json(
      { succeed: false, status: 404, message: "Not found", data: null },
      { status: 404 },
    );
  }

  const data = await readUpload("payments", safeName);
  if (!data) {
    return NextResponse.json(
      { succeed: false, status: 404, message: "Not found", data: null },
      { status: 404 },
    );
  }

  const ext = path.extname(safeName).toLowerCase();
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type":
        ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg",
      "Cache-Control": "private, no-store",
    },
  });
}
