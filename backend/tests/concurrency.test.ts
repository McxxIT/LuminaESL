import { describe, expect, it } from "vitest";
import { runLimited } from "../src/lib/concurrency";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("runLimited", () => {
  it("keeps results in input order", async () => {
    const results = await runLimited(
      [
        async () => {
          await delay(30);
          return "a";
        },
        async () => "b",
        async () => {
          await delay(10);
          return "c";
        },
      ],
      2,
    );

    expect(results).toEqual(["a", "b", "c"]);
  });

  it("never runs more than the limit at once", async () => {
    let inFlight = 0;
    let peak = 0;

    const tasks = Array.from({ length: 20 }, () => async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await delay(5);
      inFlight -= 1;
      return true;
    });

    await runLimited(tasks, 4);

    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
  });

  it("stops starting new work after a failure and rejects with that error", async () => {
    let started = 0;

    await expect(
      runLimited(
        [
          async () => {
            started += 1;
            throw new Error("boom");
          },
          async () => {
            started += 1;
            return 2;
          },
        ],
        1,
      ),
    ).rejects.toThrow("boom");

    expect(started).toBe(1);
  });
});
