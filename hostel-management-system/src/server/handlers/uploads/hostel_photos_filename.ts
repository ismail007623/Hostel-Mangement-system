import path from "path";
import { NextResponse } from "next/server";
import { readUpload } from "@/server/files";

// Public hostel gallery photos (Settings → General upload). These are
// shown on the public hostel page, so no signature — unlike private
// payment proofs under /uploads/payments/.

export async function GET(
  _req: Request,
  ctx: { params: Record<string, string> },
): Promise<NextResponse> {
  const filename = decodeURIComponent(ctx.params.filename);
  const safeName = path.basename(filename);
  if (safeName !== filename) {
    return NextResponse.json(
      { succeed: false, status: 404, message: "Not found", data: null },
      { status: 404 },
    );
  }
  const data = await readUpload("hostel-photos", safeName);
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
      "Cache-Control": "public, max-age=86400",
    },
  });
}
