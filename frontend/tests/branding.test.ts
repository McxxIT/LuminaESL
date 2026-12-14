import { beforeEach, describe, expect, test } from "vitest";
import { DEFAULT_SCHOOL_NAME } from "@/app/lib/branding";
import { getSchoolSnapshot, resetSchool } from "@/app/lib/school";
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
