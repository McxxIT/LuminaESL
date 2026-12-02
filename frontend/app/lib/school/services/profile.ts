import { isApiDataMode } from "../../auth/mode";
import {
  deleteAvatar as deleteAvatarApi,
  refreshSchoolAfterCommand,
  updateMyName as updateMyNameApi,
  uploadAvatar as uploadAvatarApi,
} from "../api/school";
import { invalidateAvatarCache } from "../avatar-cache";
import {
  avatarFilename,
  MAX_AVATAR_BYTES,
  prepareAvatarFile,
  readBlobAsDataUrl,
  validateAvatarFile,
} from "../avatar-image";
import { patch, recordActivity } from "../repositories";
import { updateSchool } from "../store";
import { requireUser } from "./common";
import { fail, run, runAsync, ServiceError, type ServiceResult } from "./result";

/** Anyone can rename themselves; the new name shows for every role. Email changes go through an admin. */
export function updateMyName(actorId: string, name: string): ServiceResult | Promise<ServiceResult> {
  if (isApiDataMode()) {
    return runAsync(async () => {
      const trimmed = name.trim().replace(/\s+/g, " ");
      if (trimmed.length < 2) throw new ServiceError("Enter your full name.");
      await updateMyNameApi(actorId, trimmed);
      await refreshSchoolAfterCommand();
    });
  }
  return run(() => updateSchool((draft) => {
    const actor = requireUser(draft, actorId);
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2) throw new ServiceError("Enter your full name.");
    if (trimmed === actor.name) return;
    patch(draft, "users", actor.id, { name: trimmed });
    recordActivity(draft, { actorId, action: "user.renamed", targetType: "user", targetId: actor.id, summary: `${actor.name} → ${trimmed}` });
  }));
}

/**
 * Upload or replace the signed-in user's profile picture. The image is
 * downscaled in the browser first; API mode stores the bytes in the `avatars`
 * bucket, demo mode keeps a small data URL in the browser store.
 */
export async function updateMyAvatar(actorId: string, file: File): Promise<ServiceResult> {
  const invalid = validateAvatarFile(file);
  if (invalid) return fail(invalid);

  const prepared = await prepareAvatarFile(file);
  if (prepared.size > MAX_AVATAR_BYTES) return fail("Profile pictures must be 2 MB or smaller.");

  if (isApiDataMode()) {
    return runAsync(async () => {
      await uploadAvatarApi(actorId, prepared, avatarFilename(prepared));
      invalidateAvatarCache(actorId);
      await refreshSchoolAfterCommand();
    });
  }

  let dataUrl: string;
  try {
    dataUrl = await readBlobAsDataUrl(prepared);
  } catch {
    return fail("Could not read that image. Try another file.");
  }

  return run(() => updateSchool((draft) => {
    const actor = requireUser(draft, actorId);
    patch(draft, "users", actor.id, { avatarUrl: dataUrl });
    recordActivity(draft, { actorId, action: "user.updated", targetType: "user", targetId: actor.id, summary: `${actor.name} (avatar)` });
  }));
}

/** Remove the signed-in user's profile picture; the initials avatar returns. */
export function removeMyAvatar(actorId: string): ServiceResult | Promise<ServiceResult> {
  if (isApiDataMode()) {
    return runAsync(async () => {
      await deleteAvatarApi(actorId);
      invalidateAvatarCache(actorId);
      await refreshSchoolAfterCommand();
    });
  }

  return run(() => updateSchool((draft) => {
    const actor = requireUser(draft, actorId);
    patch(draft, "users", actor.id, { avatarUrl: null });
    recordActivity(draft, { actorId, action: "user.updated", targetType: "user", targetId: actor.id, summary: `${actor.name} (avatar removed)` });
  }));
}
