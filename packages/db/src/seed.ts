/**
 * Development seed: categories, ~70 products with images, demo reviews and
 * an admin account. Safe to re-run — it wipes catalog/shopping tables first.
 *
 *   bun run db:seed
 */
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import {
  account,
  categories,
  db,
  productImages,
  products,
  reviews,
  sqlClient,
  user,
} from "./index";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@brand2.local";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "admin12345";

const img = (seed: string, size = 600) => `https://picsum.photos/seed/${seed}/${size}/${size}`;

/** Deterministic PRNG so every seed run produces the same catalog */
let s = 42;
const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]!;
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));

const slugify = (str: string) =>
  str
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9ก-๙]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

type SeedProduct = [title: string, brand: string, priceBaht: number];

const catalog: { name: string; slug: string; items: SeedProduct[] }[] = [
  {
    name: "อิเล็กทรอนิกส์",
    slug: "electronics",
    items: [
      ["หูฟังไร้สายตัดเสียงรบกวน Bluetooth 5.4 แบตอึด 40 ชม.", "Sonix", 3290],
      ["ลำโพงบลูทูธกันน้ำ IPX7 เสียงเบสหนัก", "Boomly", 1590],
      ["สมาร์ทวอทช์ วัดออกซิเจนในเลือด จอ AMOLED", "Pulse", 2490],
      ["กล้องแอคชั่น 4K 60fps พร้อมเคสกันน้ำ", "Vistar", 5990],
      ["พาวเวอร์แบงค์ 20000mAh ชาร์จเร็ว 65W", "Ampere", 990],
      ["ทีวี 4K UHD Smart TV 55 นิ้ว", "Lumina", 14990],
      ["เครื่องเล่นเกมพกพา จอ OLED 7 นิ้ว", "PlayCore", 11900],
      ["ปลั๊กอัจฉริยะ Wi-Fi สั่งงานด้วยเสียง (แพ็ค 4)", "HomeIQ", 790],
      ["หูฟังเกมมิ่ง 7.1 Surround ไมค์ตัดเสียง", "Raptor", 1890],
    ],
  },
  {
    name: "คอมพิวเตอร์",
    slug: "computers",
    items: [
      ["โน้ตบุ๊ก 14 นิ้ว RAM 16GB SSD 512GB", "Nimbus", 24900],
      ["คีย์บอร์ดเมคานิคอล Hot-swap RGB", "KeyForge", 2290],
      ["เมาส์ไร้สาย Ergonomic เงียบ", "Glide", 690],
      ["จอมอนิเตอร์ 27 นิ้ว 2K 165Hz IPS", "ViewMax", 7490],
      ["SSD NVMe 1TB Gen4 อ่าน 7000MB/s", "Flashpoint", 2890],
      ["เว็บแคม Full HD 1080p พร้อมไมค์คู่", "Clarity", 1290],
      ["แท่นวางโน้ตบุ๊กอะลูมิเนียม ปรับระดับได้", "Deskly", 590],
      ["เราเตอร์ Wi-Fi 7 Mesh (แพ็ค 2)", "NetWave", 8990],
    ],
  },
  {
    name: "บ้านและครัว",
    slug: "home-kitchen",
    items: [
      ["หม้อทอดไร้น้ำมัน 6 ลิตร หน้าจอดิจิทัล", "Kitcho", 2590],
      ["เครื่องชงกาแฟเอสเปรสโซ่ แรงดัน 20 บาร์", "Barista+", 6990],
      ["ชุดมีดสแตนเลส 6 ชิ้น พร้อมแท่นเสียบ", "SharpEdge", 1290],
      ["เครื่องดูดฝุ่นหุ่นยนต์ แมปบ้านด้วยเลเซอร์", "RoboClean", 9990],
      ["กระทะเคลือบหินอ่อน 28 ซม. ไม่ติดกระทะ", "Kitcho", 890],
      ["เครื่องฟอกอากาศ HEPA H13 สำหรับห้อง 40 ตร.ม.", "AirPure", 4590],
      ["ชุดผ้าปูที่นอนคอตตอน 100% 6 ฟุต", "Dreamy", 1490],
      ["ไฟ LED เส้นอัจฉริยะ 10 เมตร เปลี่ยนสีได้", "HomeIQ", 590],
      ["กล่องเก็บอาหารแก้ว ฝาล็อค (ชุด 10 ใบ)", "FreshBox", 790],
    ],
  },
  {
    name: "แฟชั่น",
    slug: "fashion",
    items: [
      ["รองเท้าวิ่งน้ำหนักเบา พื้นโฟมรีบาวด์", "Stride", 2890],
      ["เสื้อยืดคอกลม Cotton Premium (แพ็ค 3)", "Basics", 590],
      ["กางเกงยีนส์ทรงสลิม ผ้ายืด", "Denimo", 1190],
      ["กระเป๋าเป้แล็ปท็อป กันน้ำ ช่อง USB", "Carryall", 1490],
      ["นาฬิกาข้อมือควอตซ์ สายหนังแท้", "Tempo", 2990],
      ["แว่นกันแดด Polarized UV400", "Shades", 890],
      ["เสื้อแจ็คเก็ตกันลม พับเก็บได้", "Outbound", 1690],
      ["กระเป๋าสตางค์หนังแท้ RFID", "Carryall", 790],
    ],
  },
  {
    name: "หนังสือ",
    slug: "books",
    items: [
      ["ศิลปะแห่งการคิดเชิงระบบ (ฉบับปรับปรุง)", "สำนักพิมพ์ปัญญา", 350],
      ["เขียนโปรแกรม TypeScript ฉบับสมบูรณ์", "TechPress", 590],
      ["นิสัยเล็ก ๆ เปลี่ยนชีวิต", "สำนักพิมพ์ปัญญา", 295],
      ["ประวัติศาสตร์โลกฉบับย่อ", "Worldbooks", 420],
      ["การลงทุนสำหรับมือใหม่", "MoneyWise", 320],
      ["นิยายแฟนตาซี: อาณาจักรเงา เล่ม 1", "Fableworks", 380],
      ["ทำอาหารไทยง่าย ๆ ใน 30 นาที", "Kitchen Books", 260],
    ],
  },
  {
    name: "ของเล่นและเกม",
    slug: "toys-games",
    items: [
      ["ตัวต่อบล็อกเมือง 1,200 ชิ้น", "BrickTown", 1990],
      ["บอร์ดเกมวางแผน สำหรับ 2-6 คน", "TableTop", 1290],
      ["รถบังคับวิทยุ 4WD ออฟโรด", "Turbo", 1590],
      ["ตุ๊กตาหมีนุ่มนิ่ม 60 ซม.", "Cuddle", 690],
      ["ชุดทดลองวิทยาศาสตร์สำหรับเด็ก", "LabKids", 890],
      ["จิ๊กซอว์ 1000 ชิ้น วิวภูเขา", "Puzzlr", 450],
      ["โดรนติดกล้อง สำหรับมือใหม่", "SkyFly", 2490],
    ],
  },
  {
    name: "ความงาม",
    slug: "beauty",
    items: [
      ["เซรั่มวิตามินซี 20% ผิวกระจ่างใส 30ml", "Glowlab", 690],
      ["ครีมกันแดด SPF50+ PA++++ เนื้อบางเบา", "SunShield", 450],
      ["ไดร์เป่าผม ไอออนลบ ลมแรง", "Silky", 1590],
      ["ชุดแปรงแต่งหน้า 12 ชิ้น", "Artistry", 590],
      ["น้ำหอม Eau de Parfum 50ml", "Maison", 2290],
      ["เครื่องโกนหนวดไฟฟ้า กันน้ำ", "Edge", 1890],
      ["มาสก์หน้าไฮยาลูรอน (กล่อง 10 แผ่น)", "Glowlab", 390],
    ],
  },
  {
    name: "กีฬาและกิจกรรมกลางแจ้ง",
    slug: "sports-outdoors",
    items: [
      ["เสื่อโยคะ TPE หนา 8 มม. กันลื่น", "Zenfit", 690],
      ["ดัมเบลปรับน้ำหนักได้ 2-24 กก.", "IronCore", 4990],
      ["เต็นท์แคมป์ปิ้ง 4 คน กันน้ำ", "Outbound", 2990],
      ["ขวดน้ำสแตนเลสเก็บความเย็น 1 ลิตร", "HydroMax", 590],
      ["จักรยานเสือภูเขา 27.5 นิ้ว 21 สปีด", "TrailX", 8990],
      ["ไม้แบดมินตันคาร์บอน พร้อมกระเป๋า", "Smash", 1290],
      ["ลู่วิ่งไฟฟ้าพับได้ 2.5 แรงม้า", "Zenfit", 12900],
    ],
  },
];

const bulletPool = [
  "วัสดุคุณภาพสูง ทนทาน ใช้งานได้ยาวนาน",
  "รับประกันสินค้า 1 ปีเต็ม จากผู้จำหน่าย",
  "ออกแบบมาให้ใช้งานง่าย เหมาะกับทุกคนในบ้าน",
  "ผ่านการทดสอบมาตรฐานความปลอดภัย",
  "จัดส่งพร้อมคู่มือภาษาไทย",
  "น้ำหนักเบา พกพาสะดวก",
  "ประหยัดพลังงาน เป็นมิตรต่อสิ่งแวดล้อม",
  "คืนสินค้าได้ภายใน 30 วัน",
];

const reviewTexts: [number, string, string][] = [
  [5, "คุ้มค่ามาก!", "สินค้าดีเกินราคา จัดส่งไวมาก แพ็คมาอย่างดี แนะนำเลยครับ"],
  [5, "ประทับใจ", "ใช้งานมาสองสัปดาห์ ยังไม่มีปัญหาอะไร ตรงปกตามรูป"],
  [4, "ดีครับ", "โดยรวมดี มีจุดเล็ก ๆ ที่อยากให้ปรับปรุง แต่ยังคุ้มค่า"],
  [4, "ตามที่คาดไว้", "คุณภาพโอเค ราคาสมเหตุสมผล จะกลับมาซื้ออีก"],
  [3, "พอใช้", "ใช้งานได้ แต่คุณภาพยังไม่ถึงกับว้าว"],
  [2, "ไม่ค่อยตรงปก", "สีต่างจากรูปนิดหน่อย การจัดส่งช้ากว่าที่คิด"],
  [5, "ซื้อเป็นของขวัญ", "คนรับชอบมาก กล่องสวย ดูพรีเมียม"],
];

async function main() {
  console.log("Clearing existing catalog data...");
  await db.execute(
    sql`TRUNCATE order_items, orders, cart_items, wishlist_items, reviews, product_images, products, categories RESTART IDENTITY CASCADE`,
  );

  // ---- Users -------------------------------------------------------------
  console.log("Creating admin & demo users...");
  const now = new Date();
  const adminId = "user_admin_seed";
  await db.delete(user).where(sql`${user.id} like 'user_%_seed'`);
  await db.insert(user).values({
    id: adminId,
    name: "Store Admin",
    email: ADMIN_EMAIL,
    emailVerified: true,
    role: "admin",
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(account).values({
    id: "acc_admin_seed",
    accountId: adminId,
    providerId: "credential",
    userId: adminId,
    password: await hashPassword(ADMIN_PASSWORD),
  });

  const reviewerNames = ["สมชาย ใจดี", "Nok P.", "Ploy S.", "ธนากร ว.", "Jane D.", "กิตติ ร.", "Mint K."];
  const reviewerIds = reviewerNames.map((_, i) => `user_reviewer${i}_seed`);
  await db.insert(user).values(
    reviewerNames.map((name, i) => ({
      id: reviewerIds[i]!,
      name,
      email: `reviewer${i}@brand2.local`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );

  // ---- Categories & products ----------------------------------------------
  console.log("Creating categories & products...");
  let productCount = 0;
  for (const [position, cat] of catalog.entries()) {
    const [category] = await db
      .insert(categories)
      .values({ name: cat.name, slug: cat.slug, imageUrl: img(`cat-${cat.slug}`, 400), position })
      .returning();

    for (const [title, brand, priceBaht] of cat.items) {
      const priceCents = priceBaht * 100;
      const slug = `${slugify(brand)}-${slugify(title)}`.slice(0, 90) + `-${productCount + 1}`;
      const imageSeed = `p${productCount + 1}-${cat.slug}`;

      const [product] = await db
        .insert(products)
        .values({
          slug,
          title,
          brand,
          description: `${title} จากแบรนด์ ${brand} — สินค้าคุณภาพที่ผ่านการคัดสรร เหมาะสำหรับการใช้งานในชีวิตประจำวัน พร้อมบริการหลังการขายที่เชื่อถือได้`,
          bullets: [...bulletPool].sort(() => rand() - 0.5).slice(0, 5),
          priceCents,
          stock: between(0, 10) === 0 ? 0 : between(5, 250),
          categoryId: category!.id,
          imageUrl: img(`${imageSeed}-0`),
          sellerId: adminId,
        })
        .returning();

      await db.insert(productImages).values(
        [0, 1, 2, 3].map((i) => ({
          productId: product!.id,
          url: img(`${imageSeed}-${i}`, 800),
          thumbUrl: img(`${imageSeed}-${i}`, 200),
          position: i,
          status: "ready" as const,
        })),
      );

      // Reviews from demo users → aggregate rating
      const reviewers = [...reviewerIds].sort(() => rand() - 0.5).slice(0, between(0, reviewerIds.length));
      const rows = reviewers.map((userId) => {
        const [rating, rTitle, body] = pick(reviewTexts);
        return { productId: product!.id, userId, rating, title: rTitle, body, verifiedPurchase: rand() < 0.7 };
      });
      if (rows.length) {
        await db.insert(reviews).values(rows);
        const avg = rows.reduce((a, r) => a + r.rating, 0) / rows.length;
        await db
          .update(products)
          .set({ ratingAvg: Math.round(avg * 10) / 10, ratingCount: rows.length })
          .where(sql`${products.id} = ${product!.id}`);
      }
      productCount++;
    }
  }

  console.log(`Seeded ${catalog.length} categories and ${productCount} products.`);
  console.log(`Admin login → ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
}

await main();
await sqlClient.end();
