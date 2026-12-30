import { describe, expect, it } from "vitest";
import { holderFormSchema } from "./CardHolderSetup";

const address = { line1: "Main Street", city: "Asaba", state: "Delta", zipCode: "320242", country: "NG" };

describe("cardholder phone validation", () => {
  it("requires a phone number", () => {
    const result = holderFormSchema.safeParse({ ...address, phone: " " });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some((issue) => issue.path[0] === "phone" && issue.message === "Enter your phone number.")).toBe(true);
  });

  it("requires international format and accepts a valid number", () => {
    expect(holderFormSchema.safeParse({ ...address, phone: "08012345678" }).success).toBe(false);
    expect(holderFormSchema.safeParse({ ...address, phone: " +2348012345678 " }).success).toBe(true);
  });
});
