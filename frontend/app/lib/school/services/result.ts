import { PermissionError } from "../permissions";
import { ApiError } from "../../api/client";

/** Every service returns this instead of throwing, so screens can show `error` in a toast. */
export type ServiceResult<T = void> = { ok: true; value: T } | { ok: false; error: string };
export type ServiceCall<T = void> = ServiceResult<T> | Promise<ServiceResult<T>>;

export function ok<T>(value: T): ServiceResult<T>;
export function ok(): ServiceResult<void>;
export function ok<T>(value?: T): ServiceResult<T | undefined> {
  return { ok: true, value };
}

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Thrown inside an `updateSchool` mutator to abort the transaction with a user-facing message. */
export class ServiceError extends Error {}

type ValidationIssue = {
  path?: unknown;
  instancePath?: unknown;
  message?: unknown;
};

/**
 * Turn an `ApiError` into a message that names the failing payload field(s).
 * Zod issues arrive as `{ path: ["hours"], message }`; Fastify/Ajv issues as
 * `{ instancePath: "/hours", message }`. Without this the UI only ever showed
 * the generic "Invalid request payload".
 */
export function describeApiError(error: ApiError): string {
  const details = error.details;
  if (!Array.isArray(details)) return error.message;

  const messages: string[] = [];
  for (const detail of details) {
    if (typeof detail === "string") {
      messages.push(detail);
      continue;
    }
    if (typeof detail !== "object" || detail === null) continue;
    const issue = detail as ValidationIssue;
    const message = typeof issue.message === "string" ? issue.message.trim() : "";
    if (!message) continue;
    const path = Array.isArray(issue.path)
      ? issue.path.filter(
          (part): part is string | number =>
            typeof part === "string" || typeof part === "number",
        )
      : typeof issue.instancePath === "string"
        ? issue.instancePath.split("/").filter(Boolean)
        : [];
    messages.push(path.length ? `${path.join(".")}: ${message}` : message);
  }

  if (!messages.length) return error.message;
  return `${error.message}: ${messages.join("; ")}`;
}

/** Runs a service body, converting rule and permission failures into a `ServiceResult`. */
export function run<T>(body: () => T): ServiceResult<T> {
  try {
    return { ok: true, value: body() };
  } catch (error) {
    if (error instanceof ServiceError) return fail(error.message);
    if (error instanceof PermissionError) return fail("You don't have permission to do that.");
    throw error;
  }
}

/** Async equivalent used by API-backed services while keeping the same UI result contract. */
export async function runAsync<T>(body: () => Promise<T>): Promise<ServiceResult<T>> {
  try {
    return { ok: true, value: await body() };
  } catch (error) {
    if (error instanceof ServiceError) return fail(error.message);
    if (error instanceof PermissionError) return fail("You don't have permission to do that.");
    if (error instanceof ApiError) return fail(describeApiError(error));
    throw error;
  }
}
