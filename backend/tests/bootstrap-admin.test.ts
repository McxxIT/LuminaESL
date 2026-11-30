import { describe, expect, it } from "vitest";
import { assertBootstrapAllowed } from "../src/db/bootstrap-guard";

describe("bootstrap guard", () => {
  it("should refuse when an admin already exists", () => {
    expect(() => assertBootstrapAllowed(1)).toThrow(/already exists/);
    expect(() => assertBootstrapAllowed(3)).toThrow(/already exists/);
  });

  it("allows an empty database", () => {
    expect(() => assertBootstrapAllowed(0)).not.toThrow();
  });
});
