<script setup lang="ts">
import { CATEGORY_LIST, type PlaceCategory } from '~/types/trip'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  dayNumber: number
}>()

const emit = defineEmits<{
  add: [payload: {
    name: string
    category: PlaceCategory
    time: string
    area?: string
    memo?: string
  }]
}>()

const name = ref('')
const category = ref<PlaceCategory>('attraction')
const time = ref('12:00')
const area = ref('')
const memo = ref('')
const errorMsg = ref('')

function handleSubmit() {
  if (!name.value.trim()) {
    errorMsg.value = '장소 이름을 입력해 주세요.'
    return
  }
  errorMsg.value = ''
  emit('add', {
    name: name.value.trim(),
    category: category.value,
    time: time.value || '12:00',
    area: area.value.trim() || undefined,
    memo: memo.value.trim() || undefined,
  })
  name.value = ''
  category.value = 'attraction'
  time.value = '14:00'
  area.value = ''
  memo.value = ''
  open.value = false
}
</script>

<template>
  <UModal v-model:open="open" :title="`Day ${props.dayNumber} 장소 추가`" description="방문할 장소의 정보와 메모를 입력하세요.">
    <template #body>
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">장소 이름 *</label>
          <UInput v-model="name" placeholder="예: 딤딤섬, 센소지, 블루보틀" class="w-full" autofocus />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1.5">카테고리</label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="cat in CATEGORY_LIST"
              :key="cat.value"
              type="button"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition"
              :class="
                category === cat.value
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              "
              @click="category = cat.value"
            >
              <UIcon :name="cat.icon" class="w-3.5 h-3.5" />
              {{ cat.label }}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">시간</label>
            <UInput v-model="time" type="time" class="w-full" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">지역 / 동네 (선택)</label>
            <UInput v-model="area" placeholder="예: 침사추이, 소호" class="w-full" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">메모 (선택)</label>
          <UTextarea v-model="memo" :rows="2" placeholder="추천 메뉴, 예약 번호, 팁 등" class="w-full" />
        </div>

        <p v-if="errorMsg" class="text-xs text-rose-600 font-medium">
          {{ errorMsg }}
        </p>

        <div class="flex justify-end gap-2 pt-2">
          <UButton color="neutral" variant="ghost" label="취소" @click="open = false" />
          <UButton type="submit" color="primary" icon="i-lucide-map-pin-plus" label="일정에 추가" />
        </div>
      </form>
    </template>
  </UModal>
</template>
