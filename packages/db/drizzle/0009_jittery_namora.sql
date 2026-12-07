CREATE TYPE "public"."cancel_reason" AS ENUM('customer', 'expired');--> statement-breakpoint
CREATE TYPE "public"."fulfillment_status" AS ENUM('unfulfilled', 'preparing', 'shipped', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."shipment_status" AS ENUM('shipped', 'delivered');--> statement-breakpoint
ALTER TYPE "public"."ledger_account" ADD VALUE 'suspense';--> statement-breakpoint
ALTER TYPE "public"."payment_status" ADD VALUE 'expired';--> statement-breakpoint
ALTER TYPE "public"."refund_kind" ADD VALUE 'late_payment';--> statement-breakpoint
CREATE TABLE "carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carts_userId_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"payment_id" integer NOT NULL,
	"type" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipment_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"shipment_id" integer NOT NULL,
	"order_item_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "shipment_items_quantity_ck" CHECK ("shipment_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"seller_order_id" integer NOT NULL,
	"carrier" text,
	"tracking_number" text,
	"status" "shipment_status" DEFAULT 'shipped' NOT NULL,
	"shipped_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "shipping_methods" (
	"id" serial PRIMARY KEY NOT NULL,
	"store_id" integer,
	"name" text NOT NULL,
	"fee_cents" integer NOT NULL,
	"free_over_cents" integer,
	"min_days" integer NOT NULL,
	"max_days" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipping_methods_fee_ck" CHECK ("shipping_methods"."fee_cents" >= 0),
	CONSTRAINT "shipping_methods_days_ck" CHECK ("shipping_methods"."min_days" >= 0 and "shipping_methods"."max_days" >= "shipping_methods"."min_days")
);
--> statement-breakpoint
DROP INDEX "seller_orders_store_idx";--> statement-breakpoint
ALTER TABLE "cart_items" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_items" ADD COLUMN "cart_id" uuid;--> statement-breakpoint
ALTER TABLE "cart_items" ADD COLUMN "seen_price_cents" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "cancel_reason" "cancel_reason";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "tax_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD COLUMN "shipping_method_id" integer;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD COLUMN "shipping_method_name" text;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD COLUMN "shipping_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD COLUMN "discount_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD COLUMN "tax_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD COLUMN "fulfillment_status" "fulfillment_status" DEFAULT 'unfulfilled' NOT NULL;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_order_item_id_order_items_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_seller_order_id_seller_orders_id_fk" FOREIGN KEY ("seller_order_id") REFERENCES "public"."seller_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "carts_updated_idx" ON "carts" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "payment_events_payment_idx" ON "payment_events" USING btree ("payment_id","created_at");--> statement-breakpoint
CREATE INDEX "shipment_items_shipment_idx" ON "shipment_items" USING btree ("shipment_id");--> statement-breakpoint
CREATE INDEX "shipments_order_idx" ON "shipments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "shipments_seller_order_idx" ON "shipments" USING btree ("seller_order_id");--> statement-breakpoint
CREATE INDEX "shipping_methods_store_idx" ON "shipping_methods" USING btree ("store_id");--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD CONSTRAINT "seller_orders_shipping_method_id_shipping_methods_id_fk" FOREIGN KEY ("shipping_method_id") REFERENCES "public"."shipping_methods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seller_orders_store_idx" ON "seller_orders" USING btree ("store_id","fulfillment_status");--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_ck" CHECK ("cart_items"."quantity" between 1 and 30);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_money_ck" CHECK ("orders"."subtotal_cents" >= 0 and "orders"."shipping_cents" >= 0 and "orders"."discount_cents" >= 0 and "orders"."tax_cents" >= 0 and "orders"."total_cents" = "orders"."subtotal_cents" + "orders"."shipping_cents" - "orders"."discount_cents");--> statement-breakpoint
-- Members' cart lines move into one cart each; the price they last saw is today's price
INSERT INTO "carts" ("user_id") SELECT DISTINCT "user_id" FROM "cart_items" WHERE "user_id" IS NOT NULL;--> statement-breakpoint
UPDATE "cart_items" ci SET "cart_id" = c."id" FROM "carts" c WHERE c."user_id" = ci."user_id";--> statement-breakpoint
UPDATE "cart_items" ci SET "seen_price_cents" = coalesce(
  (SELECT v."price_cents" FROM "product_variants" v WHERE v."id" = ci."variant_id"),
  (SELECT p."price_cents" FROM "products" p WHERE p."id" = ci."product_id"));--> statement-breakpoint
-- Platform delivery options (the old flat rule: ฿40, free from ฿500)
INSERT INTO "shipping_methods" ("store_id", "name", "fee_cents", "free_over_cents", "min_days", "max_days", "position") VALUES
  (NULL, 'ส่งธรรมดา', 4000, 50000, 3, 5, 0),
  (NULL, 'ส่งด่วน', 8000, NULL, 1, 2, 1);--> statement-breakpoint
-- Parts already sent become shipments (with their tracking number when the store gave one)
INSERT INTO "shipments" ("order_id", "seller_order_id", "carrier", "tracking_number", "status", "shipped_at", "delivered_at")
SELECT so."order_id", so."id", so."carrier", so."tracking_number",
  CASE WHEN o."status" = 'delivered' THEN 'delivered'::"shipment_status" ELSE 'shipped'::"shipment_status" END,
  coalesce(so."shipped_at", o."shipped_at", o."created_at"),
  CASE WHEN o."status" = 'delivered' THEN coalesce(o."delivered_at", now()) END
FROM "seller_orders" so JOIN "orders" o ON o."id" = so."order_id"
WHERE so."shipped_at" IS NOT NULL OR o."status" IN ('shipped', 'delivered');--> statement-breakpoint
INSERT INTO "shipment_items" ("shipment_id", "order_item_id", "quantity")
SELECT s."id", oi."id", oi."quantity" FROM "shipments" s JOIN "order_items" oi ON oi."seller_order_id" = s."seller_order_id";--> statement-breakpoint
UPDATE "seller_orders" so SET "fulfillment_status" = (CASE
  WHEN o."status" = 'cancelled' THEN 'cancelled'
  WHEN o."status" = 'delivered' THEN 'delivered'
  WHEN so."shipped_at" IS NOT NULL OR o."status" = 'shipped' THEN 'shipped'
  ELSE 'unfulfilled' END)::"fulfillment_status"
FROM "orders" o WHERE o."id" = so."order_id";
