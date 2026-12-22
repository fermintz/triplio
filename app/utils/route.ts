import type { DayPlan, PlaceStop } from '~/types/trip'

/** Generate YYYY-MM-DD array between startDate and endDate inclusive (capped at 30 days). */
export function generateDateRange(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [startDate || new Date().toISOString().slice(0, 10)]
  }
  const dates: string[] = []
  const cursor = new Date(start)
  let safety = 0
  while (cursor <= end && safety < 30) {
    const y = cursor.getFullYear()
    const m = String(cursor.getMonth() + 1).padStart(2, '0')
    const d = String(cursor.getDate()).padStart(2, '0')
    dates.push(`${y}-${m}-${d}`)
    cursor.setDate(cursor.getDate() + 1)
    safety += 1
  }
  return dates
}

export function buildEmptyDays(startDate: string, endDate: string): DayPlan[] {
  return generateDateRange(startDate, endDate).map((date, idx) => ({
    dayNumber: idx + 1,
    date,
    stops: [],
  }))
}

export function formatKoreanShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return dateStr
  const days = ['일', '월', '화', '수', '목', '금', '토']
  return `${d.getMonth() + 1}.${d.getDate()}(${days[d.getDay()]})`
}

export function formatKoreanRange(startDate: string, endDate: string): string {
  const dates = generateDateRange(startDate, endDate)
  const nights = Math.max(0, dates.length - 1)
  const days = dates.length
  const tripLen = nights === 0 ? '당일치기' : `${nights}박 ${days}일`
  return `${startDate.replaceAll('-', '.')} ~ ${endDate.replaceAll('-', '.')} · ${tripLen}`
}

/** Deterministic pseudo-coordinates from place text when real lat/lng are missing. */
function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export interface PlottedStop {
  stop: PlaceStop
  index: number
  x: number
  y: number
  hasRealCoords: boolean
}

export function computeMapPoints(
  stops: PlaceStop[],
  width = 560,
  height = 420,
  padX = 64,
  padY = 58
): PlottedStop[] {
  if (stops.length === 0) return []

  const withCoords = stops.filter(
    (s) => typeof s.lat === 'number' && typeof s.lng === 'number'
  )

  if (withCoords.length === stops.length && stops.length > 0) {
    const lats = stops.map((s) => s.lat as number)
    const lngs = stops.map((s) => s.lng as number)
    const minLat = Math.min(...lats)
    const maxLat = Math.max(...lats)
    const minLng = Math.min(...lngs)
    const maxLng = Math.max(...lngs)
    const latSpan = Math.max(maxLat - minLat, 0.008)
    const lngSpan = Math.max(maxLng - minLng, 0.008)

    return stops.map((stop, idx) => {
      const nx = ((stop.lng as number) - minLng) / lngSpan
      const ny = 1 - ((stop.lat as number) - minLat) / latSpan
      return {
        stop,
        index: idx + 1,
        x: stops.length === 1 ? width / 2 : padX + nx * (width - padX * 2),
        y: stops.length === 1 ? height / 2 : padY + ny * (height - padY * 2),
        hasRealCoords: true,
      }
    })
  }

  // Fallback smooth layout grouped by area hash so stops in the same area sit closer
  const usableW = width - padX * 2
  const usableH = height - padY * 2
  return stops.map((stop, idx) => {
    const areaKey = (stop.area || stop.name || String(idx)).trim().toLowerCase()
    const h1 = hashString(areaKey)
    const h2 = hashString(`${stop.id}:${stop.name}`)
    const baseAngle = ((h1 % 360) * Math.PI) / 180
    const ringRadius = 0.22 + ((h1 % 50) / 100) * 0.22
    const jitterX = (((h2 % 100) / 100) - 0.5) * 0.16
    const jitterY = ((((h2 >> 4) % 100) / 100) - 0.5) * 0.16

    const nx = Math.min(0.95, Math.max(0.05, 0.5 + Math.cos(baseAngle) * ringRadius + jitterX))
    const ny = Math.min(0.92, Math.max(0.08, 0.5 + Math.sin(baseAngle) * ringRadius + jitterY))

    return {
      stop,
      index: idx + 1,
      x: padX + nx * usableW,
      y: padY + ny * usableH,
      hasRealCoords: false,
    }
  })
}

export function estimateLegDistanceKm(a: PlaceStop, b: PlaceStop): number | null {
  if (
    typeof a.lat !== 'number' ||
    typeof a.lng !== 'number' ||
    typeof b.lat !== 'number' ||
    typeof b.lng !== 'number'
  ) {
    return null
  }
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng
  const km = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return Math.round(km * 10) / 10
}
