import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { UPLOAD_DIR, verifyProofSignature } from "@/server/files";

// Payment proofs are NOT served as public static files. A proof is
// only reachable through a short-lived signed URL (see
// signedProofUrl in src/server/files.ts), issued by the payment APIs
// to the admin or to the resident who owns the payment. Unsigned,
// expired or tampered links get a 404.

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

  const base = path.resolve(process.cwd(), UPLOAD_DIR, "payments");
  const fullPath = path.resolve(base, safeName);
  if (!fullPath.startsWith(base + path.sep)) {
    return NextResponse.json(
      { succeed: false, status: 404, message: "Not found", data: null },
      { status: 404 },
    );
  }

  try {
    const data = await readFile(fullPath);
    const ext = path.extname(safeName).toLowerCase();
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": ext === ".png" ? "image/png" : "image/jpeg",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { succeed: false, status: 404, message: "Not found", data: null },
      { status: 404 },
    );
  }
}
