"use client";

import { useState } from "react";
import { Dialog } from "radix-ui";
import { useI18n } from "@/lib/i18n/client";
import type { ProductImage } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ImageGallery({ images, alt }: { images: ProductImage[]; alt: string }) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0];
  const { locale } = useI18n("shop");
  const zoomLabel = locale === "th" ? "ขยายรูปสินค้า" : "Enlarge product image";

  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row lg:sticky lg:top-28 lg:self-start">
      <div className="flex gap-2 sm:flex-col">
        {images.map((img, i) => (
          <button
            key={img.id}
            aria-label={`${alt} ${i + 1}`}
            aria-pressed={i === active}
            type="button"
            onMouseEnter={() => setActive(i)}
            onClick={() => setActive(i)}
            className={cn(
              "size-12 overflow-hidden rounded-md border p-0.5",
              i === active ? "border-link ring-2 ring-link/40" : "hover:border-link",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.thumbUrl ?? img.url ?? "/placeholder.svg"} alt="" className="h-full w-full object-contain" />
          </button>
        ))}
      </div>
      <Dialog.Root>
        <Dialog.Trigger asChild>
          <button type="button" aria-label={zoomLabel} className="flex aspect-square flex-1 cursor-zoom-in items-center justify-center">
            <img src={current?.url ?? "/placeholder.svg"} alt={alt} className="max-h-full max-w-full object-contain" />
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75" />
          <Dialog.Content className="fixed inset-4 z-50 m-auto flex max-h-[90vh] max-w-4xl flex-col items-center gap-3 rounded-xl bg-white p-4">
            <Dialog.Title className="sr-only">{zoomLabel}</Dialog.Title>
            <Dialog.Description className="sr-only">{alt}</Dialog.Description>
            <Dialog.Close className="self-end rounded-md border px-3 py-1">{locale === "th" ? "ปิด" : "Close"}</Dialog.Close>
            <img src={current?.url ?? "/placeholder.svg"} alt={alt} className="min-h-0 max-w-full flex-1 object-contain" />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
