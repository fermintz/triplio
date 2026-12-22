export type PlaceCategory = 'attraction' | 'food' | 'cafe' | 'shopping' | 'stay'

export interface PlaceStop {
  id: string
  name: string
  category: PlaceCategory
  time: string
  area?: string
  memo?: string
  /** Optional relative map coords (0–100) for route visualization */
  lat?: number
  lng?: number
}

export interface DayPlan {
  dayNumber: number
  date: string // YYYY-MM-DD
  stops: PlaceStop[]
  aiRationale?: string
  aiModel?: string
  aiSource?: 'openrouter' | 'local'
}

export interface Trip {
  id: string
  title: string
  country: string
  city: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  days: DayPlan[]
  createdAt: string
}

export interface CategoryMeta {
  value: PlaceCategory
  label: string
  icon: string
  badgeColor: 'primary' | 'secondary' | 'info' | 'warning' | 'error' | 'neutral'
  pinBg: string
  pinHex: string
  softBg: string
  textColor: string
}

export const CATEGORY_LIST: CategoryMeta[] = [
  {
    value: 'attraction',
    label: '관광',
    icon: 'i-lucide-landmark',
    badgeColor: 'info',
    pinBg: 'bg-sky-500',
    pinHex: '#0ea5e9',
    softBg: 'bg-sky-50',
    textColor: 'text-sky-700',
  },
  {
    value: 'food',
    label: '맛집',
    icon: 'i-lucide-utensils',
    badgeColor: 'warning',
    pinBg: 'bg-orange-500',
    pinHex: '#f97316',
    softBg: 'bg-orange-50',
    textColor: 'text-orange-700',
  },
  {
    value: 'cafe',
    label: '카페',
    icon: 'i-lucide-coffee',
    badgeColor: 'secondary',
    pinBg: 'bg-amber-600',
    pinHex: '#d97706',
    softBg: 'bg-amber-50',
    textColor: 'text-amber-800',
  },
  {
    value: 'shopping',
    label: '쇼핑',
    icon: 'i-lucide-shopping-bag',
    badgeColor: 'error',
    pinBg: 'bg-rose-500',
    pinHex: '#f43f5e',
    softBg: 'bg-rose-50',
    textColor: 'text-rose-700',
  },
  {
    value: 'stay',
    label: '숙소',
    icon: 'i-lucide-bed-double',
    badgeColor: 'primary',
    pinBg: 'bg-emerald-500',
    pinHex: '#10b981',
    softBg: 'bg-emerald-50',
    textColor: 'text-emerald-700',
  },
]

export function getCategoryMeta(category: PlaceCategory): CategoryMeta {
  return CATEGORY_LIST.find((c) => c.value === category) || CATEGORY_LIST[0]!
}
