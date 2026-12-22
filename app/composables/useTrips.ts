import { ref, computed, watch, onMounted } from 'vue'
import type { PlaceCategory, PlaceStop, Trip } from '~/types/trip'
import { SEED_TRIPS } from '~/data/seed'
import { buildEmptyDays } from '~/utils/route'

const STORAGE_KEY = 'triplio_trips_v1'
const ACTIVE_TRIP_KEY = 'triplio_active_trip_v1'

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

export function useTrips() {
  const trips = useState<Trip[]>('triplio-trips', () => deepClone(SEED_TRIPS))
  const activeTripId = useState<string>('triplio-active-trip-id', () => SEED_TRIPS[0]!.id)
  const activeDayNumber = useState<number>('triplio-active-day-number', () => 1)
  const hydrated = useState<boolean>('triplio-hydrated', () => false)

  const activeTrip = computed<Trip | null>(() => {
    return trips.value.find((t) => t.id === activeTripId.value) ?? trips.value[0] ?? null
  })

  const activeDay = computed(() => {
    const trip = activeTrip.value
    if (!trip) return null
    return trip.days.find((d) => d.dayNumber === activeDayNumber.value) ?? trip.days[0] ?? null
  })

  function persist() {
    if (!import.meta.client || !hydrated.value) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trips.value))
      localStorage.setItem(ACTIVE_TRIP_KEY, activeTripId.value)
    } catch {
      // Ignore storage quota errors
    }
  }

  onMounted(() => {
    if (hydrated.value) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Trip[]
        if (Array.isArray(parsed) && parsed.length > 0) {
          trips.value = parsed
        }
      }
      const savedActive = localStorage.getItem(ACTIVE_TRIP_KEY)
      if (savedActive && trips.value.some((t) => t.id === savedActive)) {
        activeTripId.value = savedActive
      } else if (trips.value[0]) {
        activeTripId.value = trips.value[0].id
      }
    } catch {
      trips.value = deepClone(SEED_TRIPS)
    }
    hydrated.value = true
  })

  watch([trips, activeTripId], persist, { deep: true })

  function selectTrip(tripId: string) {
    activeTripId.value = tripId
    activeDayNumber.value = 1
  }

  function createTrip(input: {
    title: string
    country: string
    city: string
    startDate: string
    endDate: string
  }) {
    const id = `trip-${Date.now().toString(36)}`
    const newTrip: Trip = {
      id,
      title: input.title.trim() || `${input.city.trim()} 여행`,
      country: input.country.trim() || input.city.trim(),
      city: input.city.trim() || input.country.trim(),
      startDate: input.startDate,
      endDate: input.endDate,
      days: buildEmptyDays(input.startDate, input.endDate),
      createdAt: new Date().toISOString(),
    }
    trips.value.unshift(newTrip)
    activeTripId.value = newTrip.id
    activeDayNumber.value = 1
    return newTrip
  }

  function deleteTrip(tripId: string) {
    const idx = trips.value.findIndex((t) => t.id === tripId)
    if (idx === -1) return
    trips.value.splice(idx, 1)
    if (activeTripId.value === tripId) {
      activeTripId.value = trips.value[0]?.id ?? ''
      activeDayNumber.value = 1
    }
  }

  function resetSampleTrip() {
    trips.value = deepClone(SEED_TRIPS)
    activeTripId.value = SEED_TRIPS[0]!.id
    activeDayNumber.value = 1
  }

  function addStop(input: {
    name: string
    category: PlaceCategory
    time: string
    area?: string
    memo?: string
  }) {
    const day = activeDay.value
    if (!day) return
    const stop: PlaceStop = {
      id: `stop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      category: input.category,
      time: input.time.trim() || '12:00',
      area: input.area?.trim() || undefined,
      memo: input.memo?.trim() || undefined,
    }
    day.stops.push(stop)
    day.aiRationale = undefined
  }

  function deleteStop(stopId: string) {
    const day = activeDay.value
    if (!day) return
    const idx = day.stops.findIndex((s) => s.id === stopId)
    if (idx !== -1) {
      day.stops.splice(idx, 1)
    }
  }

  function moveStop(stopId: string, direction: 'up' | 'down') {
    const day = activeDay.value
    if (!day) return
    const idx = day.stops.findIndex((s) => s.id === stopId)
    if (idx === -1) return
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= day.stops.length) return
    const [item] = day.stops.splice(idx, 1)
    if (item) {
      day.stops.splice(targetIdx, 0, item)
    }
  }

  function applyOptimizedOrder(
    orderedIds: string[],
    meta: { rationale: string; model?: string; source: 'openrouter' | 'local' }
  ) {
    const day = activeDay.value
    if (!day) return
    const stopMap = new Map(day.stops.map((s) => [s.id, s]))
    const next: PlaceStop[] = []
    for (const id of orderedIds) {
      const stop = stopMap.get(id)
      if (stop) {
        next.push(stop)
        stopMap.delete(id)
      }
    }
    for (const leftover of stopMap.values()) {
      next.push(leftover)
    }
    day.stops = next
    day.aiRationale = meta.rationale
    day.aiModel = meta.model
    day.aiSource = meta.source
  }

  return {
    trips,
    activeTripId,
    activeDayNumber,
    activeTrip,
    activeDay,
    hydrated,
    selectTrip,
    createTrip,
    deleteTrip,
    resetSampleTrip,
    addStop,
    deleteStop,
    moveStop,
    applyOptimizedOrder,
  }
}
