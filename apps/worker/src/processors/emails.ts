import type { EmailJob } from "@repo/shared";
import { marketplace } from "@repo/config";
import type { Job } from "bullmq";
import nodemailer from "nodemailer";

const transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
const from = process.env.MAIL_FROM ?? `${marketplace.name} <no-reply@brand2.local>`;
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

const baht = (cents: number) =>
  new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" }).format(cents / 100);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function render(data: EmailJob): { subject: string; html: string } {
  const orderLink = "orderId" in data ? `${webUrl}/orders/${data.orderId}` : webUrl;
  const link = "url" in data ? data.url : orderLink;
  const label = data.type === "verify-email" ? "ยืนยันอีเมล" : data.type === "reset-password" ? "ตั้งรหัสผ่านใหม่" : "ดูรายละเอียด";
  const wrap = (title: string, body: string) => `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto">
      <div style="background:${marketplace.colors["--nav"]};color:#fff;padding:16px 24px;font-size:20px;font-weight:bold">${esc(marketplace.name)}</div>
      <div style="padding:24px;border:1px solid #ddd;border-top:0">
        <h2 style="margin-top:0">${title}</h2>${body}
        <p><a href="${link}" style="background:#ffd814;color:#0f1111;padding:10px 18px;border-radius:20px;text-decoration:none">${label}</a></p>
      </div>
    </div>`;

  switch (data.type) {
    case "welcome":
      return { subject: `ยินดีต้อนรับสู่ ${marketplace.name}`, html: wrap(`สวัสดีคุณ ${esc(data.name)}`, "<p>ขอบคุณที่สมัครสมาชิก เริ่มช้อปได้เลย!</p>") };
    case "order-confirmation":
      return {
        subject: `ยืนยันคำสั่งซื้อ #${data.orderId}`,
        html: wrap("เราได้รับคำสั่งซื้อของคุณแล้ว", `<p>คำสั่งซื้อ #${data.orderId} ยอดรวม <b>${baht(data.totalCents)}</b></p>`),
      };
    case "order-paid":
      return { subject: `ชำระเงินสำเร็จ #${data.orderId}`, html: wrap("ชำระเงินเรียบร้อย", "<p>เรากำลังเตรียมจัดส่งสินค้าของคุณ</p>") };
    case "order-shipped":
      return { subject: `จัดส่งแล้ว #${data.orderId}`, html: wrap("สินค้าของคุณอยู่ระหว่างจัดส่ง", "<p>คาดว่าจะได้รับภายใน 1-3 วันทำการ</p>") };
    case "order-cancelled":
      return {
        subject: `ยกเลิกคำสั่งซื้อ #${data.orderId}`,
        html: wrap("คำสั่งซื้อถูกยกเลิก", data.refund ? "<p>เรากำลังคืนเงินเต็มจำนวน จะแจ้งอีกครั้งเมื่อคืนเงินสำเร็จ</p>" : "<p>คำสั่งซื้อนี้ยังไม่ได้ชำระเงิน จึงไม่มีการเรียกเก็บเงิน</p>"),
      };
    case "verify-email":
      return {
        subject: "ยืนยันอีเมลของคุณ",
        html: wrap(`สวัสดีคุณ ${esc(data.name)}`, "<p>กดปุ่มด้านล่างเพื่อยืนยันอีเมล ลิงก์ใช้ได้ 24 ชั่วโมง ต้องยืนยันอีเมลก่อนสั่งซื้อสินค้า</p>"),
      };
    case "reset-password":
      return {
        subject: "ตั้งรหัสผ่านใหม่",
        html: wrap("ตั้งรหัสผ่านใหม่", "<p>มีคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีนี้ ลิงก์ใช้ได้ 1 ชั่วโมง ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร</p>"),
      };
    case "refund-issued":
      return {
        subject: `คืนเงินแล้ว #${data.orderId}`,
        html: wrap(
          "คืนเงินสำเร็จ",
          `<p>เราคืนเงิน <b>${baht(data.amountCents)}</b> ${data.kind === "return" ? "สำหรับสินค้าที่ส่งคืน" : data.kind === "late_payment" ? "เพราะการชำระเงินมาถึงหลังคำสั่งซื้อหมดเวลาและสินค้าไม่พอแล้ว" : "สำหรับคำสั่งซื้อที่ยกเลิก"} ไปยังช่องทางที่คุณชำระเงินแล้ว</p>`,
        ),
      };
    case "return-rejected":
      return {
        subject: `คำขอคืนสินค้า #${data.orderId}`,
        html: wrap("ไม่สามารถรับคืนสินค้าได้", `<p>${data.note ? esc(data.note) : "คำขอคืนสินค้าของคุณไม่ผ่านการพิจารณา"}</p>`),
      };
  }
}

export async function processEmail(job: Job<EmailJob>) {
  const { subject, html } = render(job.data);
  if (!transport) {
    console.log(`[email] (no SMTP_URL) → ${job.data.to}: ${subject}`);
    return { logged: true };
  }
  const info = await transport.sendMail({ from, to: job.data.to, subject, html });
  return { messageId: info.messageId };
}
