import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { setupAdmin } from './auth.service'
import { chargeOrder } from './billing.service'
import { openShift } from './cash.service'
import { createCategory } from './categories.service'
import { createModifier, editModifier, setModifierActive } from './modifiers.service'
import { addItem, changeItemQuantity, createOrder, setItemModifiers } from './orders.service'
import { createProduct } from './products.service'

let db: AppDatabase
let burger: string
let soda: string
let bacon: string
let cheese: string
let noOnion: string
let orderId: string

const product = (categoryId: string, name: string, price: number): string =>
  createProduct(db, {
    categoryId,
    name,
    description: null,
    price,
    cost: null,
    sku: null,
    trackInventory: false,
    minStock: null
  }).id

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: 'helechos123' })
  const burgers = createCategory(db, { name: 'Hamburguesas' })
  const drinks = createCategory(db, { name: 'Bebidas' })
  burger = product(burgers.id, 'Hamburguesa', 24_000)
  soda = product(drinks.id, 'Gaseosa', 4_000)
  bacon = createModifier(db, { name: 'Extra tocineta', price: 4_000, categoryIds: [burgers.id] }).id
  cheese = createModifier(db, { name: 'Extra queso', price: 3_000, categoryIds: [burgers.id] }).id
  noOnion = createModifier(db, { name: 'Sin cebolla', price: 0, categoryIds: [burgers.id] }).id
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
  orderId = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
})

const firstLine = (detail: { items: { id: string }[] }): string => detail.items[0].id

describe('options on an order line', () => {
  it('adds the price of paid extras; indications are free', () => {
    const line = firstLine(addItem(db, orderId, { productId: burger }))
    const detail = setItemModifiers(db, line, { modifierIds: [bacon, noOnion], custom: [] })
    expect(detail.items[0]).toMatchObject({
      unitPrice: 28_000,
      lineTotal: 28_000,
      modifiers: [
        { name: 'Extra tocineta', price: 4_000 },
        { name: 'Sin cebolla', price: 0 }
      ]
    })
    expect(detail.subtotal).toBe(28_000)
  })

  it('changing or clearing the options recalculates from the product price', () => {
    const line = firstLine(addItem(db, orderId, { productId: burger, quantity: 2 }))
    setItemModifiers(db, line, { modifierIds: [bacon], custom: [] })
    expect(
      setItemModifiers(db, line, { modifierIds: [cheese], custom: [] }).items[0]
    ).toMatchObject({
      unitPrice: 27_000,
      lineTotal: 54_000
    })
    expect(setItemModifiers(db, line, { modifierIds: [], custom: [] }).items[0]).toMatchObject({
      unitPrice: 24_000,
      modifiers: []
    })
  })

  it('a plain tap never adds units to a customized line', () => {
    const line = firstLine(addItem(db, orderId, { productId: burger }))
    setItemModifiers(db, line, { modifierIds: [bacon], custom: [] })
    const detail = addItem(db, orderId, { productId: burger })
    expect(detail.items.map((item) => [item.quantity, item.unitPrice])).toEqual([
      [1, 28_000],
      [1, 24_000]
    ])
  })

  it('keeps the price the option had when chosen (RN-17)', () => {
    const line = firstLine(addItem(db, orderId, { productId: burger }))
    setItemModifiers(db, line, { modifierIds: [bacon], custom: [] })
    editModifier(db, bacon, { name: 'Extra tocineta', price: 6_000, categoryIds: [] })
    const detail = changeItemQuantity(db, line, 2)
    expect(detail.items[0]).toMatchObject({ unitPrice: 28_000, lineTotal: 56_000 })
  })

  it('only offers options of the product category, and only active ones', () => {
    const sodaLine = firstLine(addItem(db, orderId, { productId: soda }))
    expect(() => setItemModifiers(db, sodaLine, { modifierIds: [bacon], custom: [] })).toThrow(
      'no está disponible'
    )

    setModifierActive(db, cheese, false)
    const burgerLine = addItem(db, orderId, { productId: burger }).items[1].id
    expect(() => setItemModifiers(db, burgerLine, { modifierIds: [cheese], custom: [] })).toThrow(
      'no está disponible'
    )
  })

  it('a charged bill keeps its options and totals', () => {
    const line = firstLine(addItem(db, orderId, { productId: burger }))
    setItemModifiers(db, line, { modifierIds: [bacon, cheese], custom: [] })
    const paid = chargeOrder(db, orderId, {
      includeTip: false,
      tenders: [{ methodId: 'cash', amount: 31_000 }]
    })
    expect(paid.total).toBe(31_000)
    expect(paid.items[0].modifiers.map((m) => m.name)).toEqual(['Extra tocineta', 'Extra queso'])
    expect(() => setItemModifiers(db, line, { modifierIds: [], custom: [] })).toThrow('cobrada')
  })
})

describe('managing options', () => {
  it('rejects duplicated names and unknown categories', () => {
    expect(() => createModifier(db, { name: 'extra queso', price: 0, categoryIds: [] })).toThrow(
      'Ya existe'
    )
    expect(() =>
      createModifier(db, { name: 'Extra salsa', price: 0, categoryIds: ['nope'] })
    ).toThrow('categorías')
  })
})
