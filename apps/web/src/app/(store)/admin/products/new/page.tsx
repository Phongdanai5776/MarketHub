import { ProductEditor } from "@/components/admin/product-editor";
import { serverApi } from "@/lib/api";
import type { Category } from "@/lib/types";

export default async function NewProductPage() {
  const categories = await serverApi<Category[]>("/api/categories");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-medium">เพิ่มสินค้าใหม่</h1>
      <ProductEditor categories={categories} />
    </div>
  );
}
