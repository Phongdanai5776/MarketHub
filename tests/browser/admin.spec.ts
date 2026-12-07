import { expect, test } from "@playwright/test";
import { ADMIN, signIn, uniqueEmail, useThai, WEB } from "./helpers";

test("admin suspends and restores a user, and the audit log shows it", async ({ page, request }) => {
  // A fresh customer to act on
  const email = uniqueEmail("pw-ban");
  const signup = await request.post(`${WEB}/api/auth/sign-up/email`, {
    headers: { origin: WEB },
    data: { email, password: "password123", name: "ทดสอบระงับ" },
  });
  expect(signup.ok()).toBeTruthy();

  await useThai(page);
  await signIn(page, ADMIN.email, ADMIN.password);

  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  await expect(page.getByRole("heading", { name: "ผู้ใช้ (1)" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row.getByText("ใช้งานได้")).toBeVisible();

  await row.getByRole("button", { name: "ระงับบัญชี" }).click();
  await row.getByLabel("เหตุผลที่ระงับ").fill("ทดสอบจาก Playwright");
  await row.getByRole("button", { name: "ยืนยันระงับ" }).click();
  await expect(row.getByText(/ระงับเมื่อ/)).toBeVisible();
  await expect(row.getByText("ทดสอบจาก Playwright")).toBeVisible();

  // Suspended accounts cannot sign in
  const blocked = await request.post(`${WEB}/api/auth/sign-in/email`, { headers: { origin: WEB }, data: { email, password: "password123" } });
  expect(blocked.status()).toBe(403);

  await page.goto("/admin/audit");
  const entry = page.getByRole("row").filter({ hasText: email }).first();
  await expect(entry.getByText("ระงับบัญชี")).toBeVisible();
  await expect(entry.getByText("ทดสอบจาก Playwright")).toBeVisible();

  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  await page.getByRole("row").filter({ hasText: email }).getByRole("button", { name: "ยกเลิกการระงับ" }).click();
  await expect(page.getByRole("row").filter({ hasText: email }).getByText("ใช้งานได้")).toBeVisible();
});

test("admin finance page adds up", async ({ page }) => {
  await useThai(page);
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto("/admin/finance");
  await expect(page.getByRole("heading", { name: "การเงิน", exact: true })).toBeVisible();
  await expect(page.getByText("บัญชีแพลตฟอร์ม")).toBeVisible();
  await expect(page.getByText("การชำระเงินล่าสุด")).toBeVisible();
  await expect(page.getByRole("link", { name: "ร้านค้าผู้ขาย" })).toHaveCount(0);
});

