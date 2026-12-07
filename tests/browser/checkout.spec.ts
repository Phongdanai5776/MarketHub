import { expect, test } from "@playwright/test";
import { linkFromMail, uniqueEmail, useThai } from "./helpers";

/**
 * A new customer: registers → is asked to verify the email → verifies from the Mailpit email →
 * buys a T-shirt option with the WELCOME10 coupon → payment is confirmed → cancels → gets refunded.
 * Needs the demo product data (bun scripts/demo-products.ts).
 */
test("register, verify email, checkout with a coupon, cancel and get refunded", async ({ page }) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("pw-buyer");
  await useThai(page);

  // Register through the form
  await page.goto("/register");
  await page.getByLabel("ชื่อของคุณ").fill("ผู้ซื้อ เพลย์ไรท์");
  await page.getByLabel("อีเมล").fill(email);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill("password123");
  await page.getByLabel("ยืนยันรหัสผ่าน").fill("password123");
  await page.getByRole("button", { name: "สร้างบัญชี MarketHub" }).click();
  await expect(page).not.toHaveURL(/\/register/);

  // Not verified yet: the account page says so
  await page.goto("/account");
  await expect(page.getByText("ยืนยันอีเมลของคุณ")).toBeVisible();

  // Open the link from the email
  await page.goto(await linkFromMail(page.request, email, "ยืนยันอีเมล", "verify-email"));
  await expect(page).toHaveURL(/\/account\?verified=1/);
  await expect(page.getByText("ยืนยันอีเมลเรียบร้อยแล้ว")).toBeVisible();

  // Put the black M T-shirt in the cart (the product page itself is covered in storefront.spec.ts)
  const search = await (await page.request.get("/api/products?q=MH-TEE-BLK-M")).json();
  const tee = search.items[0];
  expect(tee, "demo T-shirt (run scripts/demo-products.ts)").toBeTruthy();
  const detail = await (await page.request.get(`/api/products/${encodeURIComponent(tee.slug)}`)).json();
  const blackM = detail.product.variants.find((v: { color: string; size: string }) => v.color === "ดำ" && v.size === "M");
  expect((await page.request.post("/api/cart/items", { data: { productId: tee.id, variantId: blackM.id, quantity: 1 } })).ok()).toBeTruthy();

  // Checkout: first address, coupon, place the order
  await page.goto("/checkout");
  await page.getByLabel("ชื่อ-นามสกุล").fill("ผู้ซื้อ เพลย์ไรท์");
  await page.getByLabel("เบอร์โทรศัพท์").fill("0812345678");
  await page.getByLabel("รหัสไปรษณีย์").fill("10110");
  await page.getByLabel("ที่อยู่ (บ้านเลขที่, ถนน)").fill("1 ถนนสุขุมวิท");
  await page.getByLabel("เขต / อำเภอ").fill("คลองเตย");
  await page.getByLabel("จังหวัด").fill("กรุงเทพฯ");
  await page.getByRole("button", { name: "ใช้ที่อยู่นี้" }).click();
  await expect(page.getByText("1 ถนนสุขุมวิท")).toBeVisible();

  await page.getByLabel("โค้ดส่วนลด").fill("welcome10");
  await page.getByRole("button", { name: "ใช้โค้ด" }).click();
  await expect(page.getByText("ส่วนลด (WELCOME10):")).toBeVisible();

  // Delivery is chosen per store; express costs ฿80 for this store's part
  // The radio follows the server's quote, so click and wait for it rather than .check()
  const express = page.getByTestId("checkout-group").first().getByRole("radio", { name: /ส่งด่วน/ });
  await express.click();
  await expect(express).toBeChecked();
  await expect(page.getByTestId("checkout-shipping")).toHaveText(/80/);
  await expect(page.getByText("ภาษีมูลค่าเพิ่ม 7% (รวมในราคาแล้ว):", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "สั่งซื้อสินค้า" }).first().click();
  await expect(page).toHaveURL(/\/orders\/\d+\?placed=1/);
  await expect(page.getByText("สั่งซื้อสำเร็จ ขอบคุณค่ะ!")).toBeVisible();
  await expect(page.getByText("ตัวเลือก: ดำ · M")).toBeVisible();

  // The worker confirms the (demo) payment a few seconds later; the page refreshes itself
  await expect(page.getByText("ยืนยันการชำระแล้ว")).toBeVisible({ timeout: 30_000 });

  // Cancel → full refund
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "ยกเลิกคำสั่งซื้อ" }).click();
  await expect(page.getByText(/คืนเงินแล้ว/)).toBeVisible({ timeout: 30_000 });
});
