# Commerce rules: carts, money, states, late payments

This is the rule book for the cart, checkout, fulfilment and payments. The code is the source of truth:

- `packages/db/src/pricing.ts` (money)
- `packages/db/src/cart.ts` (carts)
- `packages/db/src/order-flow.ts` (state machines, payments, shipments)

The API, the worker and the web all use these functions. None of them has its own copy of the rules.

## Carts

- **Guests have a cart.** It is identified by an httpOnly cookie, `cart_id`:
  - The cart is created only on the first add to cart, never when someone just looks at the cart.
  - The cookie lasts 30 days.
  - Guest carts untouched for 30 days are deleted by the maintenance job.
- **Merging on sign-in.** When a signed-in request still carries a guest cookie, the guest cart is merged into the member's cart:
  - It all happens in one transaction, with the guest cart row locked.
  - The same product and option become one line. Quantities are added and capped at 30.
  - The member keeps the price they had last seen.
  - The guest cart is then deleted and the cookie is cleared.
  - A stale or foreign cookie is ignored.
- **One line per product and option.** A unique key on (cart, product, variant), with NULLs not distinct, makes this hold.
- **Each line is checked** every time the cart is read:

  | Flag | When |
  |---|---|
  | `unavailable` | The product is not active, its store is not approved, or its option is turned off |
  | `out_of_stock` | Available stock is 0 |
  | `short` | The quantity is more than the available stock |
  | Price changed | The current price differs from the price the customer last saw (`seen_price_cents`) |

  - A flagged line blocks checkout until it is fixed. The cart page shows it, and `POST /orders` refuses with 409.
  - A price change does not block checkout. The cart shows the old price next to the new one until the customer presses "รับทราบราคาใหม่" (`POST /api/cart/ack-prices`).
- **Guests can fill a cart but cannot use coupons or check out.** Checkout sends them to sign in, then back to `/checkout` with the merged cart.

## Money

All amounts are integer satang (1 THB = 100). No floating point touches money. Prices include VAT.

The calculation runs in this order:

1. **Line** = unit price × quantity. The unit price comes from the option when there is one.
2. **Store subtotal** = the sum of that store's lines. The cart and the order are grouped by store; brand2.store's own goods form group `"0"`.
3. **Shipping per store** comes from the method the customer picked for that store (the default is the store's first method):
   - It is free when the store's subtotal, before any discount, reaches the method's "free over" amount. Otherwise the method's fee applies.
   - A store with no active methods of its own offers the platform defaults: ส่งธรรมดา ฿40 (free from ฿500, 3–5 days) and ส่งด่วน ฿80 (1–2 days).
4. **Coupon** applies to the whole order's goods subtotal. Shipping is never discounted.
   - A percent coupon is rounded down to the satang.
   - The discount is capped at the coupon's maximum and at the subtotal.
   - The platform pays for it.
5. **Splitting the discount between stores:**
   - Each store's share is in proportion to its subtotal, rounded down.
   - The leftover satang go to the store with the largest subtotal (the first one on a tie).
   - The shares always add up to the discount exactly.
6. **Total** = Σ (store subtotal + store shipping) − discount. The database enforces `total = subtotal + shipping − discount` and that no amount is negative.
7. **VAT 7 %** is included in the prices. It is calculated per store and rounded half up:

   `round((subtotal + shipping − discount share) × 7 / 107)`

   The order's VAT is the sum of the stores' VAT. Each seller order stores its own figures.

**The total the customer agreed to.** Checkout sends `expectedTotalCents`. If the server's total is different (a price changed, a coupon expired, free shipping no longer applies), the order is not created. The server answers `409 { code: "PRICE_CHANGED", quote }`, the page shows the new total, and the customer confirms again.

### Ledger

These entries are written when the order is paid:

| Entry | Who | Amount |
|---|---|---|
| `sale` | each store, or the platform for its own goods | + store subtotal |
| `shipping` | each store | + store shipping (no commission is taken on shipping) |
| `commission` | store | − 10 % of goods |
| `commission` | platform | + the same 10 % |
| `discount` | platform | − coupon |
| `suspense` | platform | + money that arrived for an order that can no longer be filled (see below) |

- Every refund is split in proportion to what each party got from the order.
- The books always balance: paid − refunded = platform balance + store balances + paid out.

## State machines

Allowed moves are listed in `ORDER_TRANSITIONS`, `PAYMENT_TRANSITIONS`, `FULFILLMENT_TRANSITIONS`, `REFUND_TRANSITIONS` and `SHIPMENT_TRANSITIONS`.

Every move is done as a conditional `UPDATE … WHERE status = <from>`. If two actors race, only one of them wins.

### Order

```
pending ──paid──▶ paid ──every store shipped / demo carrier──▶ shipped ──▶ delivered
   │                │
   ├─customer───────┴──▶ cancelled (reason: customer)     only while no parcel has left
   └─reservation ran out─▶ cancelled (reason: expired) ──late payment, stock still there──▶ paid
```

### Payment

```
pending ──▶ succeeded | failed
pending ──customer cancelled──▶ cancelled   (voided: the gateway will not charge it)
pending ──reservation ran out──▶ expired ──money arrives anyway──▶ succeeded
```

Every change to a payment is also recorded in `payment_events`:

`created`, `captured`, `cancelled`, `expired`, `captured_late`, `late_reinstated`, `late_refunded`, `refund_requested`

### Fulfilment (one per store part, `seller_orders.fulfillment_status`)

```
unfulfilled ──prepare──▶ preparing ──ship──▶ shipped ──▶ delivered
unfulfilled / preparing ──order cancelled──▶ cancelled ──order reinstated──▶ unfulfilled
```

- **Shipping a part** creates one `shipments` row with `shipment_items` for every line of the part. Shipping it again only corrects the carrier and tracking number.
- **Order shipped:** when every live part has shipped, the order becomes `shipped`. Parts the stores never sent are shipped by the demo carrier, without a tracking number.
- **Delivery** marks the shipments, the parts and the order as delivered.

### Refund and shipment

- Refund: `pending → succeeded | failed`. The amount is reserved on the payment first, so refunds can never add up to more than was paid.
- Shipment: `shipped → delivered`.

## Payments that arrive after the reservation expired

An unpaid order holds its stock for 15 minutes. After that the maintenance job expires it:

- the order is cancelled with reason `expired`
- the stock and the coupon use are given back
- the payment becomes `expired`

The payment is not voided, because a gateway can still confirm a charge the customer already started.

When such a payment does arrive, `confirmPayment` handles it in one transaction:

1. **The payment is recorded as `succeeded`.** The money is real, whatever happens to the order.
2. **It tries to reserve every line again** (inside a savepoint).
   - **Every line fits → the order is reinstated.**
     - The order goes back to `paid` and its cancel reason is cleared.
     - The parts return to `unfulfilled`.
     - The coupon use is counted again, even past its limit, because the customer was charged the discounted price.
     - The sale is posted to the ledger as usual.
   - **Any line does not fit, or a product was deleted → the money goes back.**
     - The savepoint is rolled back and the order stays cancelled.
     - The platform records the amount in `suspense`.
     - A full refund of kind `late_payment` is created and sent to the gateway.
     - The customer gets an email explaining why.

Both branches are covered by `bun run test:e2e`: "Price changes, stock problems, late payment".
