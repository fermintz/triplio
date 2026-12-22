<script setup lang="ts">
import { computed } from 'vue'
import { getCategoryMeta, type DayPlan } from '~/types/trip'
import { computeMapPoints, estimateLegDistanceKm } from '~/utils/route'

const props = defineProps<{
  city: string
  day: DayPlan
  selectedStopId: string | null
}>()

const emit = defineEmits<{
  select: [stopId: string | null]
}>()

const SVG_W = 560
const SVG_H = 380

const points = computed(() => computeMapPoints(props.day.stops, SVG_W, SVG_H, 68, 56))

const polylinePoints = computed(() =>
  points.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
)

const hasRealCoords = computed(() =>
  points.value.length > 0 && points.value.every((p) => p.hasRealCoords)
)

const legs = computed(() => {
  const arr: Array<{
    fromIdx: number
    toIdx: number
    fromName: string
    toName: string
    distanceKm: number | null
    midX: number
    midY: number
  }> = []
  for (let i = 0; i < points.value.length - 1; i += 1) {
    const a = points.value[i]!
    const b = points.value[i + 1]!
    arr.push({
      fromIdx: a.index,
      toIdx: b.index,
      fromName: a.stop.name,
      toName: b.stop.name,
      distanceKm: estimateLegDistanceKm(a.stop, b.stop),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    })
  }
  return arr
})

const totalDistanceKm = computed(() => {
  const valid = legs.value.filter((l) => l.distanceKm !== null)
  if (valid.length === 0 || valid.length !== legs.value.length) return null
  return Math.round(valid.reduce((sum, l) => sum + (l.distanceKm ?? 0), 0) * 10) / 10
})

const activePoint = computed(
  () => points.value.find((p) => p.stop.id === props.selectedStopId) ?? points.value[0] ?? null
)
</script>

<template>
  <div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
    <!-- Header -->
    <div class="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/60">
      <div class="flex items-center gap-2 min-w-0">
        <UIcon name="i-lucide-route" class="w-4 h-4 text-emerald-600 shrink-0" />
        <h2 class="text-base font-bold text-slate-900 truncate">
          {{ props.city }} · Day {{ props.day.dayNumber }} 동선 지도
        </h2>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span
          v-if="totalDistanceKm !== null"
          class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"
        >
          총 약 {{ totalDistanceKm }}km
        </span>
        <span
          v-else-if="points.length > 0"
          class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600"
        >
          순서 기반 동선도
        </span>
      </div>
    </div>

    <!-- Interactive SVG Route Map -->
    <div class="relative bg-gradient-to-br from-sky-50/70 via-slate-50 to-emerald-50/60 border-b border-slate-100">
      <div v-if="points.length === 0" class="h-[340px] flex flex-col items-center justify-center text-slate-400">
        <UIcon name="i-lucide-map" class="w-10 h-10 mb-2 opacity-60" />
        <p class="text-sm font-medium text-slate-500">장소를 추가하면 동선이 그려집니다</p>
      </div>

      <svg
        v-else
        :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
        class="w-full h-[320px] sm:h-[360px] block select-none"
        role="img"
        :aria-label="`${props.city} Day ${props.day.dayNumber} 여행 동선`"
      >
        <defs>
          <pattern id="triplio-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#e2e8f0" stroke-width="0.8" />
          </pattern>
        </defs>

        <!-- Subtle map grid background -->
        <rect width="100%" height="100%" fill="url(#triplio-grid)" />

        <!-- Route connector polyline -->
        <polyline
          v-if="points.length > 1"
          :points="polylinePoints"
          fill="none"
          stroke="#10b981"
          stroke-width="3.5"
          stroke-dasharray="7 6"
          stroke-linecap="round"
          stroke-linejoin="round"
          opacity="0.85"
        />

        <!-- Distance badges on leg midpoints -->
        <g v-for="leg in legs" :key="`${leg.fromIdx}-${leg.toIdx}`">
          <g v-if="leg.distanceKm !== null">
            <rect
              :x="leg.midX - 22"
              :y="leg.midY - 10"
              width="44"
              height="20"
              rx="10"
              fill="#ffffff"
              stroke="#a7f3d0"
              stroke-width="1"
            />
            <text
              :x="leg.midX"
              :y="leg.midY + 4"
              text-anchor="middle"
              font-size="10"
              font-weight="600"
              fill="#047857"
            >
              {{ leg.distanceKm }}km
            </text>
          </g>
        </g>

        <!-- Numbered Stop Pins -->
        <g
          v-for="p in points"
          :key="p.stop.id"
          class="cursor-pointer"
          @mouseenter="emit('select', p.stop.id)"
          @click="emit('select', p.stop.id)"
        >
          <circle
            v-if="props.selectedStopId === p.stop.id"
            :cx="p.x"
            :cy="p.y"
            r="22"
            :fill="getCategoryMeta(p.stop.category).pinHex"
            opacity="0.18"
          />
          <circle
            :cx="p.x"
            :cy="p.y"
            :r="props.selectedStopId === p.stop.id ? 15 : 13"
            :fill="getCategoryMeta(p.stop.category).pinHex"
            stroke="#ffffff"
            stroke-width="2.5"
          />
          <text
            :x="p.x"
            :y="p.y + 4.5"
            text-anchor="middle"
            font-size="12"
            font-weight="700"
            fill="#ffffff"
          >
            {{ p.index }}
          </text>

          <!-- Short name label -->
          <rect
            :x="p.x - Math.min(70, Math.max(36, p.stop.name.length * 4.8))"
            :y="p.y + 18"
            :width="Math.min(140, Math.max(72, p.stop.name.length * 9.6))"
            height="20"
            rx="6"
            fill="#ffffff"
            fill-opacity="0.92"
            stroke="#e2e8f0"
            stroke-width="0.9"
          />
          <text
            :x="p.x"
            :y="p.y + 32"
            text-anchor="middle"
            font-size="10.5"
            font-weight="600"
            fill="#1e293b"
          >
            {{ p.stop.name.length > 11 ? `${p.stop.name.slice(0, 10)}…` : p.stop.name }}
          </text>
        </g>
      </svg>

      <!-- Active Stop Overlay Card -->
      <div
        v-if="activePoint"
        class="m-3 p-3 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200/90 shadow-xs flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
            :class="getCategoryMeta(activePoint.stop.category).pinBg"
          >
            {{ activePoint.index }}
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-slate-900 truncate">{{ activePoint.stop.name }}</div>
            <div class="text-[11px] text-slate-500 flex items-center gap-1.5">
              <span>{{ activePoint.stop.time }}</span>
              <span v-if="activePoint.stop.area">· {{ activePoint.stop.area }}</span>
              <span>· {{ getCategoryMeta(activePoint.stop.category).label }}</span>
            </div>
          </div>
        </div>
        <span
          class="text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0"
          :class="hasRealCoords ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'"
        >
          {{ hasRealCoords ? 'GPS 좌표 기준' : '권역 추정 배치' }}
        </span>
      </div>
    </div>

    <!-- Route Sequence Strip -->
    <div v-if="points.length > 0" class="px-4 py-3 bg-white">
      <div class="text-[11px] font-semibold text-slate-500 mb-2">이동 순서 요약</div>
      <div class="flex flex-wrap items-center gap-1.5">
        <template v-for="(p, idx) in points" :key="`seq-${p.stop.id}`">
          <button
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition"
            :class="
              props.selectedStopId === p.stop.id
                ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            "
            @click="emit('select', p.stop.id)"
          >
            <span
              class="w-4 h-4 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center"
              :class="getCategoryMeta(p.stop.category).pinBg"
            >
              {{ p.index }}
            </span>
            <span class="max-w-[110px] truncate">{{ p.stop.name }}</span>
          </button>
          <UIcon
            v-if="idx < points.length - 1"
            name="i-lucide-arrow-right"
            class="w-3.5 h-3.5 text-slate-300 shrink-0"
          />
        </template>
      </div>
    </div>
  </div>
</template>
