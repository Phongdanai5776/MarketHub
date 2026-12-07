CREATE TYPE "public"."payment_method" AS ENUM('card', 'promptpay', 'banking', 'cod');--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_method" "payment_method";