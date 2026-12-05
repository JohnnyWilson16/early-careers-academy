import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { request as pwRequest } from "@playwright/test";
import { DEMO_PASSWORD, E2E_BASE_URL } from "./env";

/**
 * Each signed-in client gets its own client IP so the production sign-in rate limit
 * (5 per minute per IP) applies per test user, as it would for real users.
 * Random, because test files may load this module separately.
 */
export function nextIp() {
  const octet = () => 1 + Math.floor(Math.random() * 254);
  return `10.${octet()}.${octet()}.${octet()}`;
}

export async function apiAs(email: string, password = DEMO_PASSWORD): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({
    baseURL: E2E_BASE_URL,
    extraHTTPHeaders: { Origin: E2E_BASE_URL, "X-Forwarded-For": nextIp() },
  });
  const res = await ctx.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(res.status(), `sign in ${email}`).toBe(200);
  return ctx;
}

export async function anonymousApi(): Promise<APIRequestContext> {
  return pwRequest.newContext({ baseURL: E2E_BASE_URL, extraHTTPHeaders: { Origin: E2E_BASE_URL, "X-Forwarded-For": nextIp() } });
}

export async function data<T = unknown>(res: { json(): Promise<unknown>; status(): number; url(): string }): Promise<T> {
  const body = (await res.json()) as { data?: T; error?: unknown };
  if (res.status() >= 400) throw new Error(`${res.url()} -> ${res.status()} ${JSON.stringify(body)}`);
  return body.data as T;
}

/**
 * A browser context whose requests to the app carry their own client IP. The header is added
 * only for the app origin: on storage requests it would break the CORS preflight.
 */
export async function browserContext(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: E2E_BASE_URL, acceptDownloads: true });
  const ip = nextIp();
  await ctx.route(`${E2E_BASE_URL}/**`, (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }));
  return ctx;
}

export async function signInUi(page: Page, email: string, password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}
