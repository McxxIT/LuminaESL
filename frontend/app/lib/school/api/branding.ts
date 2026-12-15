import { ApiError, request } from "../../api/client";

/** Public branding payload used before a session exists (sign-in, set-password). */
export type PublicBranding = {
  schoolName: string;
  logoUrl: string | null;
  logoUpdatedAt: string | null;
};

/**
 * Unauthenticated read; never sends the access token or refreshes.
 *
 * Returns `null` when the deployment predates the public branding routes (404),
 * so sign-in and first paint fall back to the shared default quietly instead of
 * logging an `ApiError` on every load. Other failures still throw.
 */
export async function fetchPublicBranding(): Promise<PublicBranding | null> {
  try {
    return await request<PublicBranding>("/branding", { auth: false });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Admin only. Upload/replace the school logo; returns the fresh public URL. */
export async function uploadSchoolLogo(file: Blob, filename: string): Promise<{ logoUrl: string | null }> {
  const form = new FormData();
  form.append("file", file, filename);
  return request("/settings/logo", { method: "POST", body: form });
}

/** Admin only. Remove the school logo; the letter mark returns. */
export async function deleteSchoolLogo(): Promise<{ logoUrl: null }> {
  return request("/settings/logo", { method: "DELETE" });
}
