import { db, getSetting } from "./db";
import {
  reapplyDiscountsAfterSync,
  type PriceSyncEntry,
} from "./discounts";

export type PriceSyncResult = {
  updated: number;
  source: string;
};

export function getPriceXmlUrl(): string | null {
  const fromSettings = getSetting("price_xml_url");
  if (fromSettings && fromSettings.trim()) return fromSettings.trim();
  const fromEnv = process.env.PRICE_XML_URL;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  return null;
}

export async function syncPrices(): Promise<PriceSyncResult> {
  const url = getPriceXmlUrl();
  if (!url) {
    throw new Error(
      "Fiyat XML adresi tanımlı değil. Admin > Ayarlar bölümünden veya PRICE_XML_URL ortam değişkeninden ekleyin."
    );
  }

  const xml = await fetchRawXml(url);
  if (!xml.trim()) {
    throw new Error("Fiyat XML içeriği boş döndü.");
  }

  const records = parsePriceRecords();
  if (records.length === 0) {
    throw new Error(
      "Fiyat XML formatı tanınamadı. Adres ve örnek veri paylaşıldığında bu adaptör güncellenecek."
    );
  }

  const updateByProductCode = db.prepare(`
    UPDATE variants SET price = ?, price_source = 'xml', price_updated_at = datetime('now')
    WHERE product_id = (
      SELECT id FROM products WHERE code = ? AND source = 'xml'
    )
  `);
  const touchProductByCode = db.prepare(`
    UPDATE products SET updated_at = datetime('now')
    WHERE code = ? AND source = 'xml'
  `);
  const readByProductCode = db.prepare(`
    SELECT v.id, v.price FROM variants v
    JOIN products p ON p.id = v.product_id
    WHERE p.code = ? AND p.source = 'xml'
  `);

  let updated = 0;
  const changedVariants: PriceSyncEntry[] = [];
  const run = db.transaction(() => {
    for (const record of records) {
      const before = readByProductCode.all(record.code) as {
        id: number;
        price: number | null;
      }[];
      for (const row of before) {
        if (
          row.price === null ||
          Math.abs(row.price - record.price) > 1e-9
        ) {
          changedVariants.push({ variantId: row.id, oldPrice: row.price });
        }
      }
      const info = updateByProductCode.run(record.price, record.code);
      updated += info.changes;
      if (info.changes > 0) touchProductByCode.run(record.code);
    }
  });
  run();

  if (changedVariants.length > 0) {
    reapplyDiscountsAfterSync(changedVariants);
  }

  return { updated, source: url };
}

async function fetchRawXml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { accept: "application/xml,text/xml,*/*" },
  });
  if (!response.ok) {
    throw new Error(`Fiyat XML indirilemedi (${response.status}).`);
  }
  return response.text();
}

export type PriceRecord = {
  code: string;
  price: number;
};

export function parsePriceRecords(): PriceRecord[] {
  // Fiyat XML/API formatı henüz bilinmiyor. Adres ve örnek veri paylaşıldığında
  // bu fonksiyon gerçek alan eşlemesiyle güncellenecek. Beklenen çıktı:
  // [{ code: "1070", price: 1250.5 }, ...]
  return [];
}
