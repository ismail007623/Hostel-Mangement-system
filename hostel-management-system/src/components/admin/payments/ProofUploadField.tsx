"use client";

/* Screenshot proof for online payments (JazzCash/Easypaisa/Bank).
   Cash needs no proof, so the field only renders for online methods.
   Same rule as the backend: png/jpg, max 1MB. */

import { useEffect, useState } from "react";
import { Field, inputCls } from "@/components/ui";

export const ONLINE_METHODS = ["JazzCash", "Easypaisa", "Bank"];
export const MAX_PROOF_BYTES = 1 * 1024 * 1024;

export function proofError(file: File | null): string {
  if (!file) return "";
  if (!/\.(png|jpe?g)$/i.test(file.name)) return "Screenshot must be a png, jpg or jpeg image.";
  if (file.size > MAX_PROOF_BYTES) return "Screenshot must be smaller than 1MB.";
  return "";
}

export function ProofUploadField({
  method,
  file,
  onFile,
}: {
  method: string;
  file: File | null;
  onFile: (f: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!ONLINE_METHODS.includes(method)) return null;

  const error = proofError(file);
  return (
    <Field
      label="Payment screenshot (optional)"
      error={error || undefined}
      hint="PNG or JPG, max 1MB. Attach the JazzCash/Easypaisa/bank receipt."
    >
      <input
        type="file"
        accept="image/png,image/jpeg"
        className={`${inputCls} py-2 file:mr-3 file:rounded-btn file:border-0 file:bg-active file:px-3 file:py-1 file:text-sm file:font-semibold file:text-brand`}
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        aria-label="Payment screenshot"
      />
      {preview && !error ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Payment screenshot preview" className="mt-2 max-h-40 w-auto rounded-btn border border-line" />
      ) : null}
    </Field>
  );
}
