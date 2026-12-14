import { request } from "../../api/client";

/** Public branding payload used before a session exists (sign-in, set-password). */
export type PublicBranding = {
  schoolName: string;
  logoUrl: string | null;
  logoUpdatedAt: string | null;
};

/** Unauthenticated read; never sends the access token or refreshes. */
export function fetchPublicBranding(): Promise<PublicBranding> {
  return request<PublicBranding>("/branding", { auth: false });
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
