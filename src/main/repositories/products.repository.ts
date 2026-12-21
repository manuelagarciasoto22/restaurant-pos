import { and, asc, eq, ne, sql } from 'drizzle-orm'
import type { Product, ProductListItem } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { categories, products } from '../database/schema'

// Ordered like the order screen will show them: by category order, then by name.
export function findAllProducts(db: AppDatabase): ProductListItem[] {
  return db
    .select({
      id: products.id,
      categoryId: products.categoryId,
      name: products.name,
      description: products.description,
      price: products.price,
      cost: products.cost,
      sku: products.sku,
      trackInventory: products.trackInventory,
      stock: products.stock,
      minStock: products.minStock,
      isActive: products.isActive,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
      categoryName: categories.name
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(asc(categories.sortOrder), asc(products.name))
    .all()
}

export function findProductById(db: AppDatabase, id: string): Product | undefined {
  return db.select().from(products).where(eq(products.id, id)).get()
}

// Case-insensitive, ignoring the product being edited.
export function existsProductWithName(db: AppDatabase, name: string, exceptId = ''): boolean {
  const row = db
    .select({ id: products.id })
    .from(products)
    .where(and(sql`lower(${products.name}) = lower(${name})`, ne(products.id, exceptId)))
    .get()
  return row !== undefined
}

export function existsProductWithSku(db: AppDatabase, sku: string, exceptId = ''): boolean {
  const row = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, exceptId)))
    .get()
  return row !== undefined
}

export function insertProduct(db: AppDatabase, product: Product): void {
  db.insert(products).values(product).run()
}

export function updateProduct(
  db: AppDatabase,
  id: string,
  changes: Partial<Omit<Product, 'id' | 'createdAt'>>
): void {
  db.update(products).set(changes).where(eq(products.id, id)).run()
}
