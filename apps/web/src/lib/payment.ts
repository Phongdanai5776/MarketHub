/** Payment options at checkout. Display only: every method goes through the same demo payment flow. */
export const PAYMENT_METHODS = [
  { id: "card", label: "บัตรเครดิต / เดบิต", hint: "Visa, Mastercard, JCB" },
  { id: "promptpay", label: "พร้อมเพย์ QR", hint: "สแกนจ่ายผ่านแอปธนาคาร" },
  { id: "banking", label: "โมบายแบงก์กิ้ง", hint: "โอนผ่านแอปธนาคาร" },
  { id: "cod", label: "เก็บเงินปลายทาง", hint: "ชำระเงินสดเมื่อได้รับสินค้า" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["id"];

/** Label for an order's payment method; older orders (before the choice existed) have none. */
export const paymentLabel = (m: PaymentMethod | null | undefined) =>
  PAYMENT_METHODS.find((p) => p.id === m)?.label ?? "ชำระเงินออนไลน์ (Demo)";

export const paymentStatusLabel = {
  pending: "รอชำระเงิน",
  succeeded: "ชำระแล้ว",
  failed: "ชำระไม่สำเร็จ",
  cancelled: "ยกเลิก (ไม่ได้เรียกเก็บเงิน)",
  expired: "หมดเวลาชำระ",
} as const;

export const refundStatusLabel = { pending: "กำลังคืนเงิน", succeeded: "คืนเงินแล้ว", failed: "คืนเงินไม่สำเร็จ" } as const;
export const orderRefundStageLabels = {
  requested: "คำขอคืนสินค้ารอพิจารณา",
  pending: refundStatusLabel.pending,
  succeeded: refundStatusLabel.succeeded,
  failed: refundStatusLabel.failed,
  rejected: "ปฏิเสธคำขอคืนสินค้า",
} as const;
export type OrderRefundStage = keyof typeof orderRefundStageLabels;

export const refundKindLabel = { cancel: "ยกเลิกคำสั่งซื้อ", return: "คืนสินค้า", late_payment: "ชำระหลังหมดเวลา" } as const;

export const fulfillmentLabel = {
  unfulfilled: "รอเตรียมสินค้า",
  preparing: "กำลังเตรียมสินค้า",
  shipped: "จัดส่งแล้ว",
  delivered: "ส่งถึงแล้ว",
  cancelled: "ยกเลิก",
} as const;

/** Ledger accounts in plain words (store's point of view for sale/commission) */
export const ledgerLabel = {
  sale: "ยอดขายสินค้า",
  commission: "ค่าธรรมเนียมแพลตฟอร์ม",
  shipping: "ค่าจัดส่ง",
  discount: "ส่วนลดคูปอง",
  refund: "คืนเงินลูกค้า",
  payout: "โอนเงินให้ร้าน",
  suspense: "เงินพักรอคืนลูกค้า",
} as const;
