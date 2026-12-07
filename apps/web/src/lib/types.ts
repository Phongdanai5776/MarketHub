import type { PaymentMethod } from "./payment";

export type ProductCard = {
  id: number;
  slug: string;
  title: string;
  brand: string;
  priceCents: number;
  imageUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  soldCount: number;
  stock: number;
  storeName?: string | null;
};

export type Category = { id: number; name: string; slug: string; imageUrl: string | null; position: number };

export type ProductImage = {
  id: number;
  url: string | null;
  thumbUrl: string | null;
  position: number;
  status: "processing" | "ready" | "failed";
};

export type Product = ProductCard & {
  description: string;
  bullets: string[];
  categoryId: number;
  status: "draft" | "active" | "archived";
  category?: Category;
  images: ProductImage[];
  storeId?: number | null;
  storeName?: string | null;
  variants?: Variant[];
};

/** A sellable option of a product: colour and/or size with its own SKU, price and stock */
export type Variant = {
  id: number;
  sku: string;
  color: string | null;
  size: string | null;
  priceCents: number;
  stock: number;
  active?: boolean;
  position?: number;
};

export const variantLabel = (v: { color: string | null; size: string | null }) => [v.color, v.size].filter(Boolean).join(" · ");

export type StockReport = {
  variants: Variant[];
  reserved: { variantId: number | null; quantity: number }[];
  movements: { id: number; variantId: number | null; delta: number; reason: "checkout" | "cancel" | "expire" | "adjust" | "return"; orderId: number | null; createdAt: string }[];
};

export type Coupon = {
  id: number;
  code: string;
  description: string;
  type: "percent" | "fixed";
  value: number;
  minSubtotalCents: number;
  maxDiscountCents: number | null;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
  active: boolean;
  createdAt: string;
};

export type CouponQuote = { code: string; description: string; discountCents: number; totalCents: number };

export type FulfillmentStatus = "unfulfilled" | "preparing" | "shipped" | "delivered" | "cancelled";

export type Shipment = {
  id: number;
  orderId: number;
  sellerOrderId: number;
  carrier: string | null;
  trackingNumber: string | null;
  status: "shipped" | "delivered";
  shippedAt: string;
  deliveredAt: string | null;
};

export type SellerOrderPart = {
  id: number;
  orderId: number;
  storeId: number | null;
  storeName: string;
  subtotalCents: number;
  shippingMethodName: string | null;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  fulfillmentStatus: FulfillmentStatus;
  shipments?: Shipment[];
};

export type HomepageBanner = {
  id: number;
  title: string;
  description: string;
  href: string;
  imageUrl: string | null;
  position: number;
  active: boolean;
};

export type HomeData = {
  bestSellers: ProductCard[];
  topRated: ProductCard[];
  newest: ProductCard[];
  banners: HomepageBanner[];
  recommended: ProductCard[];
  categories: (Category & { products: Pick<ProductCard, "id" | "slug" | "title" | "imageUrl">[] })[];
};

export type SearchResult = {
  items: ProductCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  category?: Category;
  facets: { brands: { brand: string; count: number }[] };
};

export type Review = {
  id: number;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
  author: string;
  authorImage: string | null;
};

export type LineIssue = "unavailable" | "out_of_stock" | "short";

export type CartLine = {
  /** Cart line id (one per product + option) */
  id: number;
  quantity: number;
  product: ProductCard;
  variant: (Variant & { name: string }) | null;
  storeId: number | null;
  storeName: string;
  storeSlug: string | null;
  unitPriceCents: number;
  /** The price the customer last saw, when it has changed since */
  previousPriceCents: number | null;
  available: number;
  issue: LineIssue | null;
};

export type ShippingOption = {
  id: number;
  name: string;
  feeCents: number;
  freeOverCents: number | null;
  minDays: number;
  maxDays: number;
  /** What this store's part pays with this option (0 = free) */
  chargeCents: number;
};

/** One store's part of the cart */
export type CartGroup = {
  /** storeId as text, "0" for brand2.store's own goods */
  key: string;
  storeId: number | null;
  storeName: string;
  storeSlug: string | null;
  items: CartLine[];
  subtotalCents: number;
  options: ShippingOption[];
  method: ShippingOption | null;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

/** The cart priced by the server (GET /api/cart, POST /api/checkout/quote) */
export type Cart = {
  groups: CartGroup[];
  count: number;
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  coupon: { id: number; code: string; description: string; discountCents: number } | null;
  couponError: string | null;
  /** Lines that block checkout */
  issues: number;
  priceChanges: number;
};

export type ShippingMethod = {
  id: number;
  storeId: number | null;
  name: string;
  feeCents: number;
  freeOverCents: number | null;
  minDays: number;
  maxDays: number;
  position: number;
  active: boolean;
};

export type Address = {
  id: number;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  district: string;
  province: string;
  postalCode: string;
  isDefault: boolean;
};

export type OrderStatus = "pending" | "paid" | "shipped" | "delivered" | "cancelled";

export type ProductReviewDraft = Pick<Review, "rating" | "title" | "body">;

export type Order = {
  id: number;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shippingAddress: Omit<Address, "id" | "isDefault">;
  paymentMethod: PaymentMethod | null;
  returnRequestedAt: string | null;
  returnReason: string | null;
  returnStatus: ReturnStatus | null;
  returnNote: string | null;
  returnResolvedAt: string | null;
  payment?: Payment | null;
  refunds?: Refund[];
  discountCents: number;
  /** VAT included in the total */
  taxCents: number;
  couponCode: string | null;
  cancelReason: "customer" | "expired" | null;
  createdAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  items: OrderItem[];
  reviewProducts?: { productId: number; review: ProductReviewDraft | null }[];
  sellerOrders?: SellerOrderPart[];
  user?: { name: string; email: string };
};

export type OrderItem = {
  id: number;
  productId: number | null;
  title: string;
  slug: string;
  imageUrl: string | null;
  priceCents: number;
  quantity: number;
  sellerOrderId: number | null;
  variantName?: string | null;
  sku?: string | null;
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: "customer" | "seller" | "admin";
};
export type SessionData = { user: SessionUser; session: { id: string; expiresAt: string } } | null;

/* ---- payments, refunds, ledger ---- */
export type ReturnStatus = "requested" | "approved" | "rejected";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "cancelled" | "expired";
export type Payment = {
  id: number;
  orderId: number;
  method: PaymentMethod | null;
  provider: string;
  providerRef: string | null;
  amountCents: number;
  refundedCents: number;
  status: PaymentStatus;
  paidAt: string | null;
  createdAt: string;
};
export type Refund = {
  id: number;
  orderId: number;
  paymentId: number;
  amountCents: number;
  kind: "cancel" | "return" | "late_payment";
  reason: string | null;
  status: "pending" | "succeeded" | "failed";
  providerRef: string | null;
  processedAt: string | null;
  createdAt: string;
};
export type LedgerAccount = "sale" | "commission" | "shipping" | "discount" | "refund" | "payout" | "suspense";
export type LedgerEntry = {
  id: number;
  storeId: number | null;
  orderId: number | null;
  refundId: number | null;
  account: LedgerAccount;
  amountCents: number;
  memo: string | null;
  createdAt: string;
};
export type AccountTotals = Record<LedgerAccount, number>;
export type StoreBalance = { id: number; name: string; balance: number; sales: number; paidOut: number };
export type AdminFinance = {
  commissionRate: number;
  paid: { count: number; totalCents: number };
  refunded: { count: number; totalCents: number; pendingCents: number };
  platform: AccountTotals & { balance: number };
  storeBalances: StoreBalance[];
  owedToStoresCents: number;
  recentPayments: (Payment & { customer: string })[];
  recentRefunds: (Refund & { customer: string })[];
};
