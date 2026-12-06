import { describe, expect, it } from "vitest";
import { clientIpFromHeaders } from "@/lib/http/client-ip";

describe("clientIpFromHeaders", () => {
  it("takes the first X-Forwarded-For entry by default", () => {
    const h = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
    expect(clientIpFromHeaders(h, "x-forwarded-for")).toBe("203.0.113.7");
  });

  it("reads an edge header and ignores a spoofed X-Forwarded-For", () => {
    const h = new Headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.9", "true-client-ip": "198.51.100.9" });
    expect(clientIpFromHeaders(h, "true-client-ip")).toBe("198.51.100.9");
  });

  it("matches the header name without case", () => {
    const h = new Headers({ "True-Client-IP": " 198.51.100.9 " });
    expect(clientIpFromHeaders(h, "True-Client-IP")).toBe("198.51.100.9");
  });

  it("returns null when the header is missing or empty", () => {
    expect(clientIpFromHeaders(new Headers(), "true-client-ip")).toBeNull();
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": " " }), "x-forwarded-for")).toBeNull();
  });
});
