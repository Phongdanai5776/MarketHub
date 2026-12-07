import { cn } from "@/lib/utils";

/** Large price with superscript currency & satang, e.g. ฿1,290⁰⁰ */
export function Price({ cents, className }: { cents: number; className?: string }) {
  const whole = Math.floor(cents / 100).toLocaleString("th-TH");
  const fraction = String(cents % 100).padStart(2, "0");
  return (
    <span className={cn("inline-flex items-start leading-none text-[28px] font-medium", className)}>
      <span className="text-[0.45em] mt-[0.15em] mr-px">฿</span>
      {whole}
      <span className="text-[0.45em] mt-[0.15em]">{fraction}</span>
    </span>
  );
}
