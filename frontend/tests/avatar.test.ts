import { beforeEach, describe, expect, test } from "vitest";
import { getSchoolSnapshot } from "@/app/lib/school";
import { validateAvatarFile } from "@/app/lib/school/avatar-image";
import { removeMyAvatar, updateMyAvatar } from "@/app/lib/school/services/profile";
import { freshSchool } from "./helpers/school";

const STUDENT = "student-ava";

function fileOf(name: string, type: string, size?: number): File {
  const file = new File(["x"], name, { type });
  if (size !== undefined) Object.defineProperty(file, "size", { value: size });
  return file;
}

const avatarUrl = () => getSchoolSnapshot().collections.users[STUDENT]?.avatarUrl;

beforeEach(() => {
  freshSchool();
});

describe("avatar validation", () => {
  test("accepts the four image types the backend accepts", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp", "image/gif"]) {
      expect(validateAvatarFile(fileOf("me", type))).toBeNull();
    }
  });

  test("rejects other types, empty files, and oversized files", () => {
    expect(validateAvatarFile(fileOf("me.svg", "image/svg+xml"))).toBe("Upload a PNG, JPEG, WebP, or GIF image.");
    expect(validateAvatarFile(fileOf("me.png", "image/png", 0))).toBe("That image is empty. Choose another file.");
    expect(validateAvatarFile(fileOf("me.png", "image/png", 13 * 1024 * 1024))).toBe("Choose an image smaller than 12 MB.");
  });
});

describe("demo-mode profile picture", () => {
  test("stores the image as a data URL on the user", async () => {
    const result = await updateMyAvatar(STUDENT, fileOf("me.png", "image/png"));

    expect(result.ok).toBe(true);
    expect(avatarUrl()).toMatch(/^data:image\/png;base64,/);
  });

  test("removes the picture and falls back to initials", async () => {
    await updateMyAvatar(STUDENT, fileOf("me.png", "image/png"));

    const result = await removeMyAvatar(STUDENT);

    expect(result.ok).toBe(true);
    expect(avatarUrl()).toBeNull();
  });

  test("rejects an invalid file without changing the user", async () => {
    const result = await updateMyAvatar(STUDENT, fileOf("me.svg", "image/svg+xml"));

    expect(result).toEqual({ ok: false, error: "Upload a PNG, JPEG, WebP, or GIF image." });
    expect(avatarUrl()).toBeUndefined();
  });
});
