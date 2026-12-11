import { request } from "../../api/client";
import { isApiDataMode } from "../../auth/mode";
import type { SchoolPreferences } from "../types";
import { run, runAsync, ServiceError, type ServiceResult } from "./result";

export type PreferencesPayload = {
  preferences: SchoolPreferences;
  updatedAt: string | null;
};

/**
 * Save a partial preference patch for the signed-in user. Demo mode never calls
 * this: `usePreferences` persists the browser key itself.
 */
export function savePreferencesToApi(
  patch: Partial<SchoolPreferences>,
): ServiceResult<PreferencesPayload> | Promise<ServiceResult<PreferencesPayload>> {
  if (!isApiDataMode()) {
    return run(() => {
      throw new ServiceError("Preferences are stored on this device in demo mode.");
    });
  }
  return runAsync(async () => {
    if (Object.keys(patch).length === 0) {
      throw new ServiceError("Choose at least one setting to update.");
    }
    return request<PreferencesPayload>("/preferences", {
      method: "PATCH",
      body: patch,
    });
  });
}
