import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "@/app/lib/api/client";
import { DEFAULT_SCHOOL_NAME } from "@/app/lib/branding";
import { getSchoolSnapshot, resetSchool } from "@/app/lib/school";
import { fetchPublicBranding } from "@/app/lib/school/api/branding";
import { validateLogoFile } from "@/app/lib/school/logo-image";
import { removeSchoolLogo, updateSchoolLogo } from "@/app/lib/school/services/branding";
import { updateSchoolSettings } from "@/app/lib/school/services/quality";
import { freshSchool } from "./helpers/school";

const ADMIN = "admin-jamie";
const TEACHER = "teacher-alex";

function fileOf(name: string, type: string, size?: number): File {
  const file = new File(["x"], name, { type });
  if (size !== undefined) Object.defineProperty(file, "size", { value: size });
  return file;
}

const settings = () => getSchoolSnapshot().settings;

beforeEach(() => {
  freshSchool();
});

describe("logo validation", () => {
  test("accepts the three types the backend accepts", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) {
      expect(validateLogoFile(fileOf("logo", type))).toBeNull();
    }
  });

  test("rejects GIF, SVG, empty, and oversized files", () => {
    expect(validateLogoFile(fileOf("logo.gif", "image/gif"))).toBe("Upload a PNG, JPEG, or WebP image.");
    expect(validateLogoFile(fileOf("logo.svg", "image/svg+xml"))).toBe("Upload a PNG, JPEG, or WebP image.");
    expect(validateLogoFile(fileOf("logo.png", "image/png", 0))).toBe("That image is empty. Choose another file.");
    expect(validateLogoFile(fileOf("logo.png", "image/png", 6 * 1024 * 1024))).toBe("Choose a logo smaller than 5 MB.");
  });
});

describe("demo-mode school logo", () => {
  test("stores an uploaded logo as a data URL and timestamps it", async () => {
    const result = await updateSchoolLogo(ADMIN, fileOf("logo.png", "image/png"));

    expect(result.ok).toBe(true);
    expect(settings().logoUrl).toMatch(/^data:image\/png;base64,/);
    expect(settings().logoUpdatedAt).toBeTruthy();
  });

  test("removes the logo and returns to the letter mark", async () => {
    await updateSchoolLogo(ADMIN, fileOf("logo.png", "image/png"));

    const result = await removeSchoolLogo(ADMIN);

    expect(result.ok).toBe(true);
    expect(settings().logoUrl).toBeNull();
    expect(settings().logoUpdatedAt).toBeNull();
  });

  test("only an admin can change the logo", async () => {
    await expect(updateSchoolLogo(TEACHER, fileOf("logo.png", "image/png"))).resolves.toEqual({
      ok: false,
      error: "You don't have permission to do that.",
    });
  });

  test("an invalid file never changes the school", async () => {
    const result = await updateSchoolLogo(ADMIN, fileOf("logo.svg", "image/svg+xml"));

    expect(result).toEqual({ ok: false, error: "Upload a PNG, JPEG, or WebP image." });
    expect(settings().logoUrl ?? null).toBeNull();
  });

  test("reset demo restores the seed name and removes the local logo", async () => {
    await updateSchoolSettings(ADMIN, { schoolName: "Bright Path English" });
    await updateSchoolLogo(ADMIN, fileOf("logo.png", "image/png"));
    expect(settings().schoolName).toBe("Bright Path English");
    expect(settings().logoUrl).toMatch(/^data:image\/png;base64,/);

    resetSchool();

    expect(settings().schoolName).toBe(DEFAULT_SCHOOL_NAME);
    expect(settings().logoUrl ?? null).toBeNull();
    expect(settings().logoUpdatedAt ?? null).toBeNull();
  });
});

describe("school name rules", () => {
  test("accepts a normal name and trims it", async () => {
    const result = await updateSchoolSettings(ADMIN, { schoolName: "  Bright Path English  " });

    expect(result.ok).toBe(true);
    expect(settings().schoolName).toBe("Bright Path English");
  });

  test("rejects a one-character or empty name", async () => {
    await expect(await updateSchoolSettings(ADMIN, { schoolName: "A" })).toEqual({
      ok: false,
      error: "School name must be 2–200 characters.",
    });
    await expect(await updateSchoolSettings(ADMIN, { schoolName: "   " })).toEqual({
      ok: false,
      error: "School name must be 2–200 characters.",
    });
  });
});

describe("public branding fetch", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("treats a missing route as unconfigured instead of an error", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

    await expect(fetchPublicBranding()).resolves.toBeNull();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/branding");
  });

  test("returns the configured school name and logo", async () => {
    const branding = {
      schoolName: "Bright Path English",
      logoUrl: "https://cdn.example.test/school.png",
      logoUpdatedAt: "2026-01-02T03:04:05.000Z",
    };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(branding), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await expect(fetchPublicBranding()).resolves.toEqual(branding);
  });

  test("still throws on failures that are not an absent route", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "BOOM", message: "Down" } }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );

    await expect(fetchPublicBranding()).rejects.toBeInstanceOf(ApiError);
  });
});
