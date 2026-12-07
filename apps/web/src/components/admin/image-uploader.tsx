"use client";

import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { clientApi } from "@/lib/client-api";
import type { ProductImage } from "@/lib/types";

type Presign = { key: string; url: string; method: "PUT"; contentType: string };

/**
 * Upload flow:
 *   1. API returns a presigned PUT URL for R2
 *   2. Browser uploads the original directly to R2
 *   3. API registers the image → BullMQ `images` job
 *   4. Worker (sharp) creates WebP sizes and marks it ready
 */
export function ImageUploader({
  productId,
  images,
}: {
  productId: number;
  images: ProductImage[];
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const processing = images.some((i) => i.status === "processing");

  // Poll while the worker is still processing images
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(t);
  }, [processing, router]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(files.length);
    for (const file of Array.from(files)) {
      try {
        const presign = await clientApi<Presign>(`/api/admin/uploads/presign`, {
          method: "POST",
          json: { productId, contentType: file.type, size: file.size },
        });
        const put = await fetch(presign.url, { method: "PUT", body: file, headers: { "content-type": presign.contentType } });
        if (!put.ok) throw new Error(`อัปโหลดไป R2 ไม่สำเร็จ (${put.status}) — ตรวจสอบ CORS ของ bucket`);
        await clientApi(`/api/admin/products/${productId}/images`, { method: "POST", json: { key: presign.key } });
      } catch (e) {
        toast.error(`${file.name}: ${(e as Error).message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    router.refresh();
  };

  const remove = async (imageId: number) => {
    await clientApi(`/api/admin/products/${productId}/images/${imageId}`, { method: "DELETE" });
    router.refresh();
  };

  return (
    <div className="rounded-lg border bg-white p-5">
      <h2 className="mb-3 font-bold">รูปภาพสินค้า</h2>
      <div className="flex flex-wrap gap-3">
        {images.map((img) => (
          <div key={img.id} className="group relative size-28 overflow-hidden rounded-md border bg-[#f7f7f7]">
            {img.status === "ready" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img.thumbUrl ?? img.url ?? ""} alt="" className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                {img.status === "processing" ? <Loader2 className="size-5 animate-spin" /> : null}
                {img.status === "processing" ? "กำลังประมวลผล" : "ล้มเหลว"}
              </div>
            )}
            <button
              onClick={() => remove(img.id)}
              aria-label="ลบรูป"
              className="absolute top-1 right-1 hidden rounded bg-white/90 p-1 text-deal shadow group-hover:block"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        <button
          onClick={() => input.current?.click()}
          disabled={uploading > 0}
          className="flex size-28 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed text-xs text-muted-foreground hover:bg-accent"
        >
          {uploading > 0 ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
          {uploading > 0 ? `อัปโหลด ${uploading}` : "เพิ่มรูปภาพ"}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          hidden
          onChange={(e) => {
            void upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
