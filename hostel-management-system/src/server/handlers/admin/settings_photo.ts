import path from "path";
import { randomUUID } from "crypto";
import { handle, ok, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import { isAllowedImage, saveUpload } from "@/server/files";

// Hostel photo upload (Settings → General). Public gallery photos:
// stored under hostel-photos/ and served without a signature by
// /uploads/hostel-photos/<filename> (unlike private payment proofs).
// Same rule as proof uploads: image only, max 1MB.

const MAX_BYTES = 1024 * 1024;

export const POST = handle(async (req) => {
  const user = await requireAdmin(req);
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    throw new ApiError(400, "Upload a photo file.");
  }
  const form = await req.formData();
  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    throw new ApiError(400, "Choose a photo to upload.");
  }
  if (!isAllowedImage(photo.name)) {
    throw new ApiError(400, "Photo must be a JPG, PNG or WebP image.");
  }
  if (photo.size > MAX_BYTES) {
    throw new ApiError(400, "Photo is larger than 1MB. Please choose a smaller photo.");
  }
  const ext = path.extname(photo.name).toLowerCase();
  const filename = `hostel-${user.hostelId}-${Date.now()}-${randomUUID().slice(0, 8)}${ext}`;
  await saveUpload("hostel-photos", filename, Buffer.from(await photo.arrayBuffer()));
  return ok({ url: `/uploads/hostel-photos/${filename}` }, "Photo uploaded", 201);
});
