import { createElement } from 'react'
import {
  Beer,
  CirclePlus,
  CakeSlice,
  Coffee,
  Croissant,
  CupSoda,
  Drumstick,
  Egg,
  Fish,
  Hamburger,
  IceCreamCone,
  Martini,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
  type LucideProps
} from 'lucide-react'

// The design uses line icons instead of photos. Each category gets one from its
// name, so a restaurant does not have to pick icons by hand. Checked in order:
// "hamburguesa de pollo" is a burger, not chicken.
const RULES: [RegExp, LucideIcon][] = [
  [/adicion|extra|acompanamiento/, CirclePlus],
  [/hamburgues|burger/, Hamburger],
  [/perro|salchi|sandwich|sanduche|wrap|taco/, Sandwich],
  [/pizza/, Pizza],
  [/cerveza|beer/, Beer],
  [/coctel|cocktail|licor|trago/, Martini],
  [/vino/, Wine],
  [/cafe|tinto|chocolate|aromatica|te\b/, Coffee],
  [/helado/, IceCreamCone],
  [/postre|torta|pastel|dulce/, CakeSlice],
  [/bebida|gaseosa|jugo|refresco|limonada|soda|agua/, CupSoda],
  [/ensalada|entrada/, Salad],
  [/sopa|almuerzo|corriente|caldo/, Soup],
  [/pollo|alita|ala\b|asado|parrilla|carne/, Drumstick],
  [/pescado|mar\b|marisco|ceviche/, Fish],
  [/desayuno|huevo/, Egg],
  [/pan|panaderia|arepa|empanada/, Croissant]
]

function normalize(text: string): string {
  // NFD splits "é" into "e" + accent; the accents are then removed.
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
}

export function categoryIcon(categoryName: string): LucideIcon {
  const name = normalize(categoryName)
  return RULES.find(([pattern]) => pattern.test(name))?.[1] ?? UtensilsCrossed
}

// <CategoryIcon name="Bebidas" /> instead of picking the icon inside a render,
// so React always sees the same component type.
export function CategoryIcon({
  name,
  ...props
}: { name: string } & LucideProps): React.JSX.Element {
  return createElement(categoryIcon(name), props)
}

// Accent-insensitive search: "cafe" finds "Café".
export function matchesSearch(text: string, term: string): boolean {
  return normalize(text).includes(normalize(term))
}
