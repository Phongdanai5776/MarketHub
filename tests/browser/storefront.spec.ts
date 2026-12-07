import { expect, test } from "@playwright/test";
import { ADMIN, signIn, useThai } from "./helpers";

test("guest fills a cart, signs in at checkout and the cart comes along", async ({ page }) => {
  await useThai(page);
  await page.goto("/");
  await page.getByPlaceholder("ค้นหา MarketHub").fill("หูฟัง");
  await page.getByRole("button", { name: "ค้นหา", exact: true }).click();
  await expect(page).toHaveURL(/\/s\?q=/);
  await expect(page.getByText("ผลการค้นหา").first()).toBeVisible();

  await page.locator('main a[href^="/dp/"]').first().click();
  await expect(page).toHaveURL(/\/dp\//);
  const title = (await page.locator("h1").first().textContent())!.trim();
  await page.getByRole("button", { name: "เพิ่มลงในตะกร้า" }).click();
  await expect(page.getByText("เพิ่มลงในตะกร้าแล้ว").first()).toBeVisible();

  // The guest cart is grouped by store and shows when to choose delivery
  await page.goto("/cart");
  await expect(page.getByTestId("cart-group").first()).toBeVisible();
  await expect(page.getByText(title).first()).toBeVisible();
  await expect(page.getByText("เลือกวิธีจัดส่งได้ตอนชำระเงิน", { exact: true })).toBeVisible();
  await expect(page.getByText(/ภาษีมูลค่าเพิ่ม/)).toHaveCount(0);

  // Checkout needs an account: sign in, land back on checkout with the same item
  await page.getByRole("link", { name: "ดำเนินการชำระเงิน" }).click();
  await expect(page).toHaveURL(/\/signin\?redirect=%2Fcheckout|\/signin\?redirect=\/checkout/);
  await page.getByLabel("อีเมล").fill(ADMIN.email);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(ADMIN.password);
  await page.getByRole("button", { name: "ดำเนินการต่อ" }).click();
  await expect(page).toHaveURL(/\/checkout/);
  await expect(page.getByTestId("checkout-group").getByText(title).first()).toBeVisible();

  // Leave the admin's cart as it was
  const cart = await (await page.request.get("/api/cart")).json();
  for (const g of cart.groups) for (const l of g.items) if (l.product.title === title) await page.request.delete(`/api/cart/items/${l.id}`);
});

test("language switch turns the storefront to English and back", async ({ page }) => {
  await useThai(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "th");
  await expect(page.getByText("บัญชีและรายการ")).toBeVisible();

  await page.getByRole("group", { name: "ภาษา" }).first().getByRole("button", { name: /EN/ }).click();
  await expect(page.getByText("Account & Lists")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("link", { name: "Electronics" }).first()).toBeVisible();

  // Survives navigation (cookie)
  await page.goto("/cart");
  await expect(page.getByText(/Your cart is empty|Shopping Cart|Sign in to your account/).first()).toBeVisible();

  await page.getByRole("group", { name: "Language" }).first().getByRole("button", { name: /TH/ }).click();
  await expect(page.getByText("บัญชีและรายการ")).toBeVisible();
});

test("signed-in shopper picks a colour and size and adds it to the cart", async ({ page }) => {
  await useThai(page);
  await signIn(page, ADMIN.email, ADMIN.password);
  const search = await (await page.request.get("/api/products?q=MH-TEE-BLK-M")).json();
  expect(search.items?.length, "demo T-shirt missing (run scripts/demo-products.ts)").toBeGreaterThan(0);
  await page.goto(`/dp/${search.items[0].slug}`);

  await expect(page.getByText("เลือกตัวเลือกเพื่อดูจำนวนคงเหลือ")).toBeVisible();
  await page.getByRole("button", { name: "ดำ", exact: true }).click();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByText(/SKU.*MH-TEE-BLK-M/)).toBeVisible();
  await page.getByRole("button", { name: "เพิ่มลงในตะกร้า" }).click();
  await expect(page.getByText("เพิ่มลงในตะกร้าแล้ว")).toBeVisible();

  await page.goto("/cart");
  const line = page.locator("main").getByText("ดำ · M");
  await expect(line).toBeVisible();
  // Leave the cart as it was
  await page.getByRole("button", { name: "ลบ" }).first().click();
  await expect(page.getByText("ตะกร้าของคุณว่างเปล่า")).toBeVisible();
});
