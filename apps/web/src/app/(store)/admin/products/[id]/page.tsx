import Link from "next/link";
import { ImageUploader } from "@/components/admin/image-uploader";
import { ProductEditor } from "@/components/admin/product-editor";
import { StockPanel } from "@/components/admin/stock-panel";
import { VariantManager } from "@/components/admin/variant-manager";
import { SpecificationEditor, type SpecificationData } from "@/components/admin/specification-editor";
import { serverApi, serverApiOr404 } from "@/lib/api";
import type { Category, Product, StockReport } from "@/lib/types";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, categories, stock, specs] = await Promise.all([
    serverApiOr404<Product>(`/api/admin/products/${id}`),
    serverApi<Category[]>("/api/categories"),
    serverApi<StockReport>(`/api/admin/products/${id}/stock`),
    serverApi<SpecificationData>(`/api/admin/products/${id}/specifications`),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-medium">แก้ไขสินค้า #{product.id}</h1>
        {product.storeId == null && product.status === "active" && <Link href={`/dp/${product.slug}`} className="link text-sm">ดูหน้าสินค้า ↗</Link>}
      </div>
      <ImageUploader productId={product.id} images={product.images} />
      <ProductEditor categories={categories} product={product} />
      <SpecificationEditor productId={product.id} data={specs} />
      <VariantManager productId={product.id} variants={product.variants ?? []} />
      <StockPanel report={stock} productStock={product.stock} />
    </div>
  );
}
