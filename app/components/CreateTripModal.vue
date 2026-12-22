<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  create: [payload: {
    title: string
    country: string
    city: string
    startDate: string
    endDate: string
  }]
}>()

const today = new Date()
const plus3 = new Date(today)
plus3.setDate(today.getDate() + 3)
const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const title = ref('')
const country = ref('')
const city = ref('')
const startDate = ref(fmt(today))
const endDate = ref(fmt(plus3))
const errorMsg = ref('')

function handleSubmit() {
  if (!city.value.trim() && !country.value.trim()) {
    errorMsg.value = '국가 또는 도시 이름을 입력해 주세요.'
    return
  }
  if (!startDate.value || !endDate.value || endDate.value < startDate.value) {
    errorMsg.value = '종료일은 시작일과 같거나 이후여야 합니다.'
    return
  }
  errorMsg.value = ''
  const resolvedCity = city.value.trim() || country.value.trim()
  const resolvedCountry = country.value.trim() || city.value.trim()
  emit('create', {
    title: title.value.trim() || `${resolvedCity} 여행`,
    country: resolvedCountry,
    city: resolvedCity,
    startDate: startDate.value,
    endDate: endDate.value,
  })
  title.value = ''
  country.value = ''
  city.value = ''
  open.value = false
}
</script>

<template>
  <UModal v-model:open="open" title="새 여행 만들기" description="국가·도시와 날짜를 입력하면 일자별 탭이 자동으로 생성됩니다.">
    <template #body>
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">국가 *</label>
            <UInput v-model="country" placeholder="예: 일본, 홍콩, 대만" class="w-full" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">도시 *</label>
            <UInput v-model="city" placeholder="예: 도쿄, 오사카, 타이베이" class="w-full" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">여행 제목</label>
          <UInput v-model="title" placeholder="예: 도쿄 3박 4일 먹방 여행 (비워두면 자동 생성)" class="w-full" />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">시작일</label>
            <UInput v-model="startDate" type="date" class="w-full" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">종료일</label>
            <UInput v-model="endDate" type="date" class="w-full" />
          </div>
        </div>

        <p v-if="errorMsg" class="text-xs text-rose-600 font-medium">
          {{ errorMsg }}
        </p>

        <div class="flex justify-end gap-2 pt-2">
          <UButton color="neutral" variant="ghost" label="취소" @click="open = false" />
          <UButton type="submit" color="primary" icon="i-lucide-plus" label="여행 추가" />
        </div>
      </form>
    </template>
  </UModal>
</template>
