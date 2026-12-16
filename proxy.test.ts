import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

function request(path: string, cookie?: string) {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

describe("authentication redirects", () => {
  it("allows the sign-in page when a session cookie is present", () => {
    const response = proxy(
      request("/continue", "kellon_onboarded=true; session_token=expired"),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("allows onboarding when an old session cookie is present", () => {
    const response = proxy(request("/onboarding", "session_token=expired"));

    expect(response.headers.get("location")).toBeNull();
  });

  it("sends signed-out users to sign-in after onboarding", () => {
    const response = proxy(request("/", "kellon_onboarded=true"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/continue");
  });

  it("sends new users to onboarding", () => {
    const response = proxy(request("/"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/onboarding");
  });
});
