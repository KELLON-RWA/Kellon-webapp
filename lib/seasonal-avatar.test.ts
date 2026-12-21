import { describe, expect, it } from "vitest";
import { getAvatarSeason } from "./seasonal-avatar";

describe("seasonal avatar", () => {
  it("uses Christmas throughout December in the local time zone", () => {
    expect(getAvatarSeason(new Date(2026, 11, 1))).toBe("christmas");
    expect(getAvatarSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(
      "christmas",
    );
  });

  it("switches to confetti at local midnight and ends after January 7", () => {
    expect(getAvatarSeason(new Date(2027, 0, 1))).toBe("new-year");
    expect(getAvatarSeason(new Date(2027, 0, 7, 23, 59))).toBe("new-year");
    expect(getAvatarSeason(new Date(2027, 0, 8))).toBeNull();
    expect(getAvatarSeason(new Date(2027, 10, 30))).toBeNull();
  });

  it("switches at different instants for different local time zones", () => {
    const originalTimezone = process.env.TZ;
    const instant = new Date("2027-01-01T00:30:00Z");
    try {
      process.env.TZ = "Africa/Lagos";
      expect(getAvatarSeason(instant)).toBe("new-year");
      process.env.TZ = "America/New_York";
      expect(getAvatarSeason(instant)).toBe("christmas");
    } finally {
      if (originalTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = originalTimezone;
    }
  });
});
