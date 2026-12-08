import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { CollectionModel, ProductModel, VariantModel } from '../src/models/index.js';
import { seedDatabase } from '../src/seed/seedService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXPORT_PATH = path.resolve(__dirname, '../src/seed/catalog-snapshot.json');

async function main() {
  await connectDatabase();
  await seedDatabase({ reset: false });

  const [collections, products, variants] = await Promise.all([
    CollectionModel.find({}).sort({ sortOrder: 1 }).lean(),
    ProductModel.find({}).sort({ slug: 1 }).lean(),
    VariantModel.find({}).sort({ sku: 1 }).lean(),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    counts: {
      collections: collections.length,
      products: products.length,
      variants: variants.length,
    },
    collections,
    products,
    variants,
  };

  await fs.writeFile(EXPORT_PATH, JSON.stringify(payload, null, 2), 'utf-8');
  console.log('Exported normalized TRAK snapshot to', EXPORT_PATH, payload.counts);
  await disconnectDatabase();
}

main().catch((err) => {
  console.error('Snapshot export failed:', err);
  process.exit(1);
});
