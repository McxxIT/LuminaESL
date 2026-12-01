import { describe, expect, test, vi } from "vitest";
import { classifyRoom, launchClassroom } from "@/app/lib/teacherClassroom";

describe("classifyRoom", () => {
  test("should classify only http(s) URLs as links", () => {
    expect(classifyRoom("https://meet.google.com/abc-defg-hij")).toEqual({ type: "link", url: "https://meet.google.com/abc-defg-hij" });
    expect(classifyRoom("http://example.com/room")).toEqual({ type: "link", url: "http://example.com/room" });
    expect(classifyRoom("javascript:alert(1)")).toEqual({ type: "code", code: "javascript:alert(1)" });
    expect(classifyRoom("data:text/html,hi")).toEqual({ type: "code", code: "data:text/html,hi" });
    expect(classifyRoom("ftp://files.example.com")).toEqual({ type: "code", code: "ftp://files.example.com" });
  });

  test("plain codes and schemeless hosts are codes", () => {
    expect(classifyRoom("ABC-123")).toEqual({ type: "code", code: "ABC-123" });
    expect(classifyRoom("zoom.us/j/1")).toEqual({ type: "code", code: "zoom.us/j/1" });
    expect(classifyRoom("  ESL-42  ")).toEqual({ type: "code", code: "ESL-42" });
  });

  test("empty values are none", () => {
    expect(classifyRoom(undefined)).toEqual({ type: "none" });
    expect(classifyRoom("")).toEqual({ type: "none" });
    expect(classifyRoom("   ")).toEqual({ type: "none" });
  });
});

describe("launchClassroom", () => {
  test("opens a link without touching the clipboard", async () => {
    const win = { opener: {} as unknown };
    const open = vi.fn(() => win);
    const writeText = vi.fn(async () => undefined);
    await expect(launchClassroom({ type: "link", url: "https://x.test/r" }, { open, writeText })).resolves.toBe("opened");
    expect(open).toHaveBeenCalledWith("https://x.test/r");
    expect(writeText).not.toHaveBeenCalled();
  });

  test("should null the opener on the opened window", async () => {
    const win = { opener: { evil: true } as unknown };
    await launchClassroom({ type: "link", url: "https://x.test/r" }, { open: () => win, writeText: async () => undefined });
    expect(win.opener).toBeNull();
  });

  test("still reports opened when nulling the opener throws", async () => {
    const win = Object.defineProperty({}, "opener", { set() { throw new Error("denied"); }, get: () => null }) as { opener: unknown };
    await expect(launchClassroom({ type: "link", url: "https://x.test/r" }, { open: () => win, writeText: async () => undefined })).resolves.toBe("opened");
  });

  test("should fall back to copy when the opener returns no window", async () => {
    const writeText = vi.fn(async () => undefined);
    await expect(launchClassroom({ type: "link", url: "https://x.test/r" }, { open: () => null, writeText })).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith("https://x.test/r");
  });

  test("copies a code", async () => {
    const open = vi.fn(() => null);
    const writeText = vi.fn(async () => undefined);
    await expect(launchClassroom({ type: "code", code: "ABC-123" }, { open, writeText })).resolves.toBe("copied");
    expect(open).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith("ABC-123");
  });

  test("reports failed when the clipboard throws", async () => {
    await expect(launchClassroom({ type: "code", code: "ABC-123" }, { open: () => null, writeText: async () => { throw new Error("denied"); } })).resolves.toBe("failed");
    await expect(launchClassroom({ type: "code", code: "ABC-123" }, { open: () => null, writeText: () => { throw new Error("sync"); } })).resolves.toBe("failed");
  });

  test("none does nothing", async () => {
    const open = vi.fn(() => null);
    const writeText = vi.fn(async () => undefined);
    await expect(launchClassroom({ type: "none" }, { open, writeText })).resolves.toBe("none");
    expect(open).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });
});
