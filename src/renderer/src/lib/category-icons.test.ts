import { Beer, Coffee, CupSoda, Hamburger, Soup, UtensilsCrossed } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { categoryIcon, matchesSearch } from './category-icons'

describe('categoryIcon', () => {
  it('picks an icon from the category name, ignoring case and accents', () => {
    expect(categoryIcon('Hamburguesas')).toBe(Hamburger)
    expect(categoryIcon('Hamburguesa de pollo')).toBe(Hamburger)
    expect(categoryIcon('CERVEZAS')).toBe(Beer)
    expect(categoryIcon('Café y aromáticas')).toBe(Coffee)
    expect(categoryIcon('Bebidas')).toBe(CupSoda)
    expect(categoryIcon('Almuerzos')).toBe(Soup)
  })

  it('falls back to a generic icon', () => {
    expect(categoryIcon('Promociones')).toBe(UtensilsCrossed)
  })
})

describe('matchesSearch', () => {
  it('ignores case and accents', () => {
    expect(matchesSearch('Café con leche', 'cafe')).toBe(true)
    expect(matchesSearch('Limonada', 'LIMO')).toBe(true)
    expect(matchesSearch('Limonada', 'cerveza')).toBe(false)
  })
})
