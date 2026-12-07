ALTER TABLE "cart_items" DROP CONSTRAINT "cart_items_line_uq";--> statement-breakpoint
ALTER TABLE "cart_items" DROP CONSTRAINT "cart_items_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "cart_items" ALTER COLUMN "cart_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_items" ALTER COLUMN "seen_price_cents" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_items" DROP COLUMN "user_id";--> statement-breakpoint
ALTER TABLE "seller_orders" DROP COLUMN "carrier";--> statement-breakpoint
ALTER TABLE "seller_orders" DROP COLUMN "tracking_number";--> statement-breakpoint
ALTER TABLE "seller_orders" DROP COLUMN "shipped_at";--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_line_uq" UNIQUE NULLS NOT DISTINCT("cart_id","product_id","variant_id");