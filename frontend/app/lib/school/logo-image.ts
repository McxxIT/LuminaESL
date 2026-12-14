/**
 * School-logo validation and demo-mode encoding.
 *
 * The backend accepts PNG/JPEG/WebP up to 1 MB (SVG is rejected because it can
 * carry script). Demo mode keeps the logo in the browser store, so it is capped
 * much smaller (~200 KB) and downscaled to 512 px on its longest edge.
 */

/** Mirrors the backend's logo allowlist; GIF and SVG are rejected. */
export const LOGO_TYPES = /^image\/(png|jpeg|webp)$/;
/** Backend request cap. */
export const MAX_LOGO_BYTES = 1024 * 1024;
/** Demo store cap for the inline data URL. */
export const MAX_DEMO_LOGO_BYTES = 200 * 1024;
/** Larger originals are accepted locally and downscaled before upload. */
export const MAX_LOGO_INPUT_BYTES = 5 * 1024 * 1024;

const LOGO_MAX_EDGE = 512;

/** Returns a user-facing error, or null when the file can be used. */
export function validateLogoFile(file: File): string | null {
  if (!LOGO_TYPES.test(file.type)) return "Upload a PNG, JPEG, or WebP image.";
  if (file.size === 0) return "That image is empty. Choose another file.";
  if (file.size > MAX_LOGO_INPUT_BYTES) return "Choose a logo smaller than 5 MB.";
  return null;
}

/**
 * Re-encode the logo to a PNG capped at 512 px on its longest edge, keeping
 * transparency so the mark stays legible on both themes. Falls back to the
 * original bytes when the browser cannot decode or encode it.
 */
export async function prepareLogoFile(file: File): Promise<Blob> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const longestEdge = Math.max(bitmap.width, bitmap.height);
    if (longestEdge <= LOGO_MAX_EDGE && file.size <= MAX_DEMO_LOGO_BYTES) {
      bitmap.close();
      return file;
    }

    const scale = Math.min(1, LOGO_MAX_EDGE / longestEdge);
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
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return blob && blob.size > 0 ? blob : file;
  } catch {
    return file;
  }
}

/** Filename whose extension matches the bytes actually uploaded. */
export function logoFilename(blob: Blob): string {
  const extension = blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1] || "png";
  return `logo.${extension}`;
}
