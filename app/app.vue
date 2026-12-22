<script setup lang="ts">
import { ref } from 'vue'
import { formatKoreanRange, formatKoreanShortDate } from '~/utils/route'
import type { PlaceCategory } from '~/types/trip'

const {
  trips,
  activeTripId,
  activeDayNumber,
  activeTrip,
  activeDay,
  selectTrip,
  createTrip,
  deleteTrip,
  resetSampleTrip,
  addStop,
  deleteStop,
  moveStop,
  applyOptimizedOrder,
} = useTrips()

const showCreateTrip = ref(false)
const showAddPlace = ref(false)
const selectedStopId = ref<string | null>(null)
const mobileTab = ref<'timeline' | 'map'>('timeline')
const optimizing = ref(false)
const toastMessage = ref<string | null>(null)

function showToast(msg: string) {
  toastMessage.value = msg
  setTimeout(() => {
    if (toastMessage.value === msg) toastMessage.value = null
  }, 3200)
}

function handleCreateTrip(payload: {
  title: string
  country: string
  city: string
  startDate: string
  endDate: string
}) {
  const trip = createTrip(payload)
  showToast(`'${trip.title}' 일정이 생성되었습니다.`)
}

function handleDeleteTrip(id: string, title: string) {
  deleteTrip(id)
  showToast(`'${title}' 여행을 삭제했습니다.`)
}

function handleAddPlace(payload: {
  name: string
  category: PlaceCategory
  time: string
  area?: string
  memo?: string
}) {
  addStop(payload)
  showToast(`'${payload.name}' 장소를 추가했습니다.`)
}

async function handleOptimizeRoute() {
  const trip = activeTrip.value
  const day = activeDay.value
  if (!trip || !day || day.stops.length < 2) return

  optimizing.value = true
  try {
    const res = await $fetch<{
      orderedIds: string[]
      rationale: string
      source: 'openrouter' | 'local'
      model?: string
    }>('/api/optimize-route', {
      method: 'POST',
      body: {
        city: trip.city,
        dayNumber: day.dayNumber,
        stops: day.stops,
      },
    })
    applyOptimizedOrder(res.orderedIds, {
      rationale: res.rationale,
      source: res.source,
      model: res.model,
    })
    showToast(
      res.source === 'openrouter'
        ? 'AI가 최적의 동선을 추천했습니다!'
        : '스마트 로컬 정렬로 동선을 정리했습니다.'
    )
  } catch {
    showToast('동선 최적화 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
  } finally {
    optimizing.value = false
  }
}
</script>

<template>
  <UApp>
    <div class="min-h-screen bg-[#f6f8fa] text-slate-900 flex flex-col">
      <!-- Top Header (Triple-inspired crisp bar) -->
      <header class="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-xs shrink-0">
              <UIcon name="i-lucide-compass" class="w-5 h-5" />
            </div>
            <div class="flex items-baseline gap-2 min-w-0">
              <span class="text-lg font-extrabold tracking-tight text-slate-900">triplio</span>
              <span class="hidden sm:inline text-xs font-medium text-slate-500 truncate">
                스마트 여행 일정 & AI 동선 플래너
              </span>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <UButton
              v-if="trips.length === 0"
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-rotate-ccw"
              label="홍콩 샘플 복원"
              @click="resetSampleTrip"
            />
            <UButton
              size="sm"
              color="primary"
              icon="i-lucide-plus"
              label="새 여행"
              @click="showCreateTrip = true"
            />
          </div>
        </div>
      </header>

      <!-- Main Content -->
      <main class="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 flex-1 space-y-4">
        <!-- Toast Notification -->
        <Transition
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="opacity-0 -translate-y-2"
          enter-to-class="opacity-100 translate-y-0"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="opacity-100"
          leave-to-class="opacity-0"
        >
          <div
            v-if="toastMessage"
            class="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
          >
            <UIcon name="i-lucide-check-circle-2" class="w-4 h-4 text-emerald-400" />
            {{ toastMessage }}
          </div>
        </Transition>

        <!-- Empty State (no trips) -->
        <div
          v-if="!activeTrip"
          class="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4"
        >
          <div class="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
            <UIcon name="i-lucide-plane" class="w-7 h-7" />
          </div>
          <div>
            <h1 class="text-lg font-bold text-slate-900">등록된 여행이 없습니다</h1>
            <p class="text-sm text-slate-500 mt-1">새 여행을 만들거나 홍콩 3박 4일 샘플 일정을 불러와 보세요.</p>
          </div>
          <div class="flex items-center justify-center gap-2">
            <UButton color="primary" icon="i-lucide-plus" label="새 여행 만들기" @click="showCreateTrip = true" />
            <UButton color="neutral" variant="soft" icon="i-lucide-rotate-ccw" label="샘플 일정 불러오기" @click="resetSampleTrip" />
          </div>
        </div>

        <template v-else>
          <!-- Trip Selector Strip -->
          <section class="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 space-y-3">
            <div class="flex items-center gap-2 overflow-x-auto triplio-scroll pb-1">
              <button
                v-for="trip in trips"
                :key="trip.id"
                type="button"
                class="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition shrink-0"
                :class="
                  trip.id === activeTripId
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                "
                @click="selectTrip(trip.id)"
              >
                <UIcon name="i-lucide-map-pin" class="w-3.5 h-3.5" />
                <span>{{ trip.city }}</span>
                <span class="opacity-70 font-medium">{{ trip.days.length }}일</span>
              </button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {{ activeTrip.country }}
                  </span>
                  <h1 class="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                    {{ activeTrip.title }}
                  </h1>
                </div>
                <p class="text-xs sm:text-sm text-slate-500 mt-1 flex items-center gap-1.5">
                  <UIcon name="i-lucide-calendar" class="w-3.5 h-3.5 text-slate-400" />
                  <span>{{ formatKoreanRange(activeTrip.startDate, activeTrip.endDate) }}</span>
                </p>
              </div>

              <div class="flex items-center gap-2">
                <UButton
                  size="xs"
                  color="error"
                  variant="ghost"
                  icon="i-lucide-trash-2"
                  label="여행 삭제"
                  @click="handleDeleteTrip(activeTrip.id, activeTrip.title)"
                />
              </div>
            </div>

            <!-- Day Tabs -->
            <div class="flex items-center gap-2 overflow-x-auto triplio-scroll pt-2 border-t border-slate-100">
              <button
                v-for="day in activeTrip.days"
                :key="day.dayNumber"
                type="button"
                class="flex flex-col items-start px-3.5 py-2 rounded-xl border transition shrink-0 min-w-[88px]"
                :class="
                  day.dayNumber === activeDayNumber
                    ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100'
                "
                @click="activeDayNumber = day.dayNumber; selectedStopId = null"
              >
                <span class="text-xs font-extrabold">Day {{ day.dayNumber }}</span>
                <span
                  class="text-[11px] font-medium"
                  :class="day.dayNumber === activeDayNumber ? 'text-emerald-50' : 'text-slate-500'"
                >
                  {{ formatKoreanShortDate(day.date) }} · {{ day.stops.length }}곳
                </span>
              </button>
            </div>
          </section>

          <!-- Mobile Tabbed Toggle (일정 / 동선 지도) -->
          <div class="lg:hidden grid grid-cols-2 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              class="py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition"
              :class="
                mobileTab === 'timeline'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              "
              @click="mobileTab = 'timeline'"
            >
              <UIcon name="i-lucide-list-ordered" class="w-4 h-4" />
              일정 타임라인
            </button>
            <button
              type="button"
              class="py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition"
              :class="
                mobileTab === 'map'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              "
              @click="mobileTab = 'map'"
            >
              <UIcon name="i-lucide-route" class="w-4 h-4" />
              동선 지도
            </button>
          </div>

          <!-- Split Panel on PC / Tabbed on Mobile -->
          <section v-if="activeDay" class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div
              class="lg:col-span-6 xl:col-span-5"
              :class="mobileTab === 'timeline' ? 'block' : 'hidden lg:block'"
            >
              <ItineraryTimeline
                :day="activeDay"
                :selected-stop-id="selectedStopId"
                :optimizing="optimizing"
                @select="selectedStopId = $event"
                @move="moveStop"
                @remove="deleteStop"
                @open-add="showAddPlace = true"
                @optimize="handleOptimizeRoute"
              />
            </div>

            <div
              class="lg:col-span-6 xl:col-span-7 lg:sticky lg:top-20"
              :class="mobileTab === 'map' ? 'block' : 'hidden lg:block'"
            >
              <RouteMapPanel
                :city="activeTrip.city"
                :day="activeDay"
                :selected-stop-id="selectedStopId"
                @select="selectedStopId = $event"
              />
            </div>
          </section>
        </template>
      </main>

      <!-- Modals -->
      <CreateTripModal v-model:open="showCreateTrip" @create="handleCreateTrip" />
      <AddPlaceModal
        v-if="activeDay"
        v-model:open="showAddPlace"
        :day-number="activeDay.dayNumber"
        @add="handleAddPlace"
      />
    </div>
  </UApp>
</template>
