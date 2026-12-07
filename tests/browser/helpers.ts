import { type APIRequestContext, expect, type Page } from "@playwright/test";

export const MAILPIT = process.env.MAILPIT ?? "http://localhost:8025";
export const WEB = process.env.WEB ?? "http://localhost:3000";

/** Admin account from the local development seed. */
export const ADMIN = { email: "admin@brand2.local", password: "admin12345" };

export const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}@example.com`;

/** Newest email to `to` whose subject contains `subject`, read from Mailpit. Returns the first link containing `part`. */
export async function linkFromMail(request: APIRequestContext, to: string, subject: string, part: string) {
  for (let i = 0; i < 40; i++) {
    const list = await (await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    const m = list?.messages?.find((x: { Subject: string }) => x.Subject.includes(subject));
    if (m) {
      const html: string = (await (await request.get(`${MAILPIT}/api/v1/message/${m.ID}`)).json()).HTML;
      const href = html.match(new RegExp(`href="([^"]*${part}[^"]*)"`))?.[1]?.replace(/&amp;/g, "&");
      if (href) return href;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no "${subject}" email for ${to}`);
}

/** Thai is the default; tests pin it so text selectors are stable. */
export async function useThai(page: Page) {
  await page.context().addCookies([{ name: "lang", value: "th", url: WEB }]);
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/signin");
  await page.getByLabel("อีเมล").fill(email);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ดำเนินการต่อ" }).click();
  await expect(page).not.toHaveURL(/\/signin/);
}
