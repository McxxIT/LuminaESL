/**
 * Profile-picture validation and client-side downscaling.
 *
 * The backend caps an avatar at 2 MB and accepts PNG/JPEG/WebP/GIF
 * (`backend/src/routes/users.ts`). Modern phone photos are often larger than
 * that, so a normal picture is re-encoded to a 320px JPEG before it is uploaded.
 * Demo mode stores the same small image as a data URL in the browser store.
 */

/** Mirrors the backend's `AVATAR_TYPES`. */
export const AVATAR_TYPES = /^image\/(png|jpeg|webp|gif)$/;
/** The backend rejects payloads above 2 MB. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
/** Larger originals are accepted locally and downscaled before upload. */
export const MAX_AVATAR_INPUT_BYTES = 12 * 1024 * 1024;

const AVATAR_MAX_EDGE = 320;
const AVATAR_QUALITY = 0.85;

/** Returns a user-facing error, or null when the file can be used. */
export function validateAvatarFile(file: File): string | null {
  if (!AVATAR_TYPES.test(file.type)) return "Upload a PNG, JPEG, WebP, or GIF image.";
  if (file.size === 0) return "That image is empty. Choose another file.";
  if (file.size > MAX_AVATAR_INPUT_BYTES) return "Choose an image smaller than 12 MB.";
  return null;
}

/**
 * Re-encode the image to a JPEG capped at 320px on its longest edge. Small
 * files that are already inside the cap keep their original bytes (and
 * transparency/animation). Falls back to the original when the browser cannot
 * decode or encode the image.
 */
export async function prepareAvatarFile(file: File): Promise<Blob> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const longestEdge = Math.max(bitmap.width, bitmap.height);

    if (longestEdge <= AVATAR_MAX_EDGE && file.size <= 512 * 1024) {
      bitmap.close();
      return file;
    }

    const scale = Math.min(1, AVATAR_MAX_EDGE / longestEdge);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }

    // JPEG has no alpha; fill white so transparent PNGs do not turn black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", AVATAR_QUALITY));
    return blob && blob.size > 0 && blob.size <= MAX_AVATAR_BYTES ? blob : file;
  } catch {
    return file;
  }
}

export async function readBlobAsDataUrl(blob: Blob): Promise<string> {
  // Works in the browser and in the node-based Vitest environment (no FileReader there).
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return `data:${blob.type || "application/octet-stream"};base64,${btoa(binary)}`;
}

/** Filename whose extension matches the bytes actually uploaded. */
export function avatarFilename(blob: Blob): string {
  const extension = blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1] || "png";
  return `avatar.${extension}`;
}
