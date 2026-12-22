<script setup lang="ts">
import { getCategoryMeta, type DayPlan } from '~/types/trip'
import { formatKoreanShortDate } from '~/utils/route'

const props = defineProps<{
  day: DayPlan
  selectedStopId: string | null
  optimizing: boolean
}>()

const emit = defineEmits<{
  select: [stopId: string | null]
  move: [stopId: string, direction: 'up' | 'down']
  remove: [stopId: string]
  openAdd: []
  optimize: []
}>()
</script>

<template>
  <div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
    <!-- Panel Header -->
    <div class="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
      <div>
        <div class="flex items-center gap-2">
          <h2 class="text-base font-bold text-slate-900">Day {{ props.day.dayNumber }}</h2>
          <span class="text-xs font-medium text-slate-500">
            {{ formatKoreanShortDate(props.day.date) }}
          </span>
          <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
            {{ props.day.stops.length }}곳
          </span>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-sparkles"
          :loading="props.optimizing"
          :disabled="props.day.stops.length < 2"
          label="AI 동선 최적화"
          @click="emit('optimize')"
        />
        <UButton
          size="xs"
          color="primary"
          icon="i-lucide-plus"
          label="장소 추가"
          @click="emit('openAdd')"
        />
      </div>
    </div>

    <!-- AI Rationale Banner -->
    <div
      v-if="props.day.aiRationale"
      class="mx-4 mt-4 p-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5"
      :class="
        props.day.aiSource === 'openrouter'
          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
          : 'bg-sky-50/80 border-sky-200 text-sky-900'
      "
    >
      <UIcon
        :name="props.day.aiSource === 'openrouter' ? 'i-lucide-sparkles' : 'i-lucide-route'"
        class="w-4 h-4 shrink-0 mt-0.5"
        :class="props.day.aiSource === 'openrouter' ? 'text-emerald-600' : 'text-sky-600'"
      />
      <div class="min-w-0 flex-1">
        <div class="font-semibold mb-0.5 flex items-center gap-1.5 flex-wrap">
          <span>{{ props.day.aiSource === 'openrouter' ? 'AI 동선 추천 완료' : '스마트 로컬 동선 정렬' }}</span>
          <span
            v-if="props.day.aiModel"
            class="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/80 text-emerald-700 border border-emerald-200/70"
          >
            {{ props.day.aiModel }}
          </span>
        </div>
        <p>{{ props.day.aiRationale }}</p>
      </div>
    </div>

    <!-- Timeline Body -->
    <div class="p-4 sm:p-5 flex-1">
      <div v-if="props.day.stops.length === 0" class="py-14 text-center">
        <div class="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
          <UIcon name="i-lucide-map-pin" class="w-6 h-6" />
        </div>
        <p class="text-sm font-semibold text-slate-700">아직 등록된 일정이 없어요</p>
        <p class="text-xs text-slate-500 mt-1 mb-4">장소를 추가하고 AI 동선 최적화로 편하게 정리해 보세요.</p>
        <UButton color="primary" size="sm" icon="i-lucide-plus" label="첫 장소 추가하기" @click="emit('openAdd')" />
      </div>

      <ol v-else class="relative space-y-0">
        <li
          v-for="(stop, idx) in props.day.stops"
          :key="stop.id"
          class="relative flex gap-3.5 pb-4 last:pb-0 group"
          @mouseenter="emit('select', stop.id)"
          @mouseleave="emit('select', null)"
        >
          <!-- Vertical connector line -->
          <div class="relative flex flex-col items-center shrink-0">
            <div
              class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-xs z-10 ring-4 ring-white transition-transform"
              :class="[
                getCategoryMeta(stop.category).pinBg,
                props.selectedStopId === stop.id ? 'scale-110' : '',
              ]"
            >
              {{ idx + 1 }}
            </div>
            <div
              v-if="idx < props.day.stops.length - 1"
              class="w-0.5 flex-1 bg-slate-200 my-1 rounded-full"
            />
          </div>

          <!-- Stop card -->
          <div
            class="flex-1 min-w-0 rounded-xl border p-3 sm:p-3.5 transition cursor-pointer"
            :class="
              props.selectedStopId === stop.id
                ? 'border-emerald-300 bg-emerald-50/40 shadow-xs'
                : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60'
            "
            @click="emit('select', stop.id)"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap mb-1">
                  <span class="text-xs font-bold text-slate-500 tabular-nums">
                    {{ stop.time }}
                  </span>
                  <span
                    class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    :class="[getCategoryMeta(stop.category).softBg, getCategoryMeta(stop.category).textColor]"
                  >
                    <UIcon :name="getCategoryMeta(stop.category).icon" class="w-3 h-3" />
                    {{ getCategoryMeta(stop.category).label }}
                  </span>
                  <span
                    v-if="stop.area"
                    class="inline-flex items-center gap-0.5 text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded"
                  >
                    <UIcon name="i-lucide-map-pin" class="w-2.5 h-2.5" />
                    {{ stop.area }}
                  </span>
                </div>

                <h3 class="text-sm font-bold text-slate-900 leading-snug">
                  {{ stop.name }}
                </h3>
                <p v-if="stop.memo" class="text-xs text-slate-500 mt-1 leading-relaxed">
                  {{ stop.memo }}
                </p>
              </div>

              <!-- Reorder / Delete actions -->
              <div class="flex items-center gap-0.5 shrink-0">
                <UButton
                  icon="i-lucide-chevron-up"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  :disabled="idx === 0"
                  aria-label="위로 이동"
                  @click.stop="emit('move', stop.id, 'up')"
                />
                <UButton
                  icon="i-lucide-chevron-down"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  :disabled="idx === props.day.stops.length - 1"
                  aria-label="아래로 이동"
                  @click.stop="emit('move', stop.id, 'down')"
                />
                <UButton
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  size="xs"
                  aria-label="장소 삭제"
                  @click.stop="emit('remove', stop.id)"
                />
              </div>
            </div>
          </div>
        </li>
      </ol>
    </div>
  </div>
</template>
