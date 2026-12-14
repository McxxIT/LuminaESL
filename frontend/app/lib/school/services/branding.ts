import { isApiDataMode } from "../../auth/mode";
import { deleteSchoolLogo as deleteSchoolLogoApi, uploadSchoolLogo as uploadSchoolLogoApi } from "../api/branding";
import { refreshSchoolAfterCommand } from "../api/school";
import { readBlobAsDataUrl } from "../avatar-image";
import { logoFilename, MAX_DEMO_LOGO_BYTES, MAX_LOGO_BYTES, prepareLogoFile, validateLogoFile } from "../logo-image";
import { assertCan } from "../permissions";
import { recordActivity } from "../repositories";
import { updateSchool } from "../store";
import { requireUser } from "./common";
import { fail, run, runAsync, ServiceResult } from "./result";

/** Branding: the admin-editable school logo (the name lives in `quality.ts`). */

/**
 * Upload or replace the school logo. API mode validates in the browser, sends
 * the bytes to `/settings/logo`, and refreshes the bootstrap. Demo mode stores a
 * small data URL in the browser store and stays fully local.
 */
export async function updateSchoolLogo(actorId: string, file: File): Promise<ServiceResult> {
  const invalid = validateLogoFile(file);
  if (invalid) return fail(invalid);

  const prepared = await prepareLogoFile(file);
  const demo = !isApiDataMode();
  const cap = demo ? MAX_DEMO_LOGO_BYTES : MAX_LOGO_BYTES;
  if (prepared.size > cap) {
    return fail(
      demo
        ? "That logo is too large. Choose an image under 200 KB."
        : "School logos must be 1 MB or smaller.",
    );
  }

  if (!demo) {
    return runAsync(async () => {
      await uploadSchoolLogoApi(prepared, logoFilename(prepared));
      await refreshSchoolAfterCommand();
    });
  }

  let dataUrl: string;
  try {
    dataUrl = await readBlobAsDataUrl(prepared);
  } catch {
    return fail("Could not read that image. Try another file.");
  }
  if (dataUrl.length > MAX_DEMO_LOGO_BYTES * 1.4) {
    return fail("That logo is too large. Choose an image under 200 KB.");
  }

  return run(() => updateSchool((draft) => {
    const actor = requireUser(draft, actorId);
    assertCan(draft, actor, "settings.edit");
    draft.settings = {
      ...draft.settings,
      logoUrl: dataUrl,
      logoUpdatedAt: new Date().toISOString(),
    };
    recordActivity(draft, {
      actorId,
      action: "settings.logo_updated",
      targetType: "school",
      targetId: "settings",
      summary: "Logo updated",
    });
  }));
}

/** Remove the school logo; the letter mark returns. */
export function removeSchoolLogo(actorId: string): ServiceResult | Promise<ServiceResult> {
  if (isApiDataMode()) {
    return runAsync(async () => {
      await deleteSchoolLogoApi();
      await refreshSchoolAfterCommand();
    });
  }

  return run(() => updateSchool((draft) => {
    const actor = requireUser(draft, actorId);
    assertCan(draft, actor, "settings.edit");
    draft.settings = { ...draft.settings, logoUrl: null, logoUpdatedAt: null };
    recordActivity(draft, {
      actorId,
      action: "settings.logo_updated",
      targetType: "school",
      targetId: "settings",
      summary: "Logo removed",
    });
  }));
}
