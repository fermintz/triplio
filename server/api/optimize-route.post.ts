interface StopInput {
  id: string
  name: string
  category: string
  time: string
  area?: string
  memo?: string
  lat?: number
  lng?: number
}

interface OptimizeBody {
  city?: string
  dayNumber?: number
  stops?: StopInput[]
}

interface OptimizeResult {
  orderedIds: string[]
  rationale: string
  source: 'openrouter' | 'local'
  model?: string
}

function haversineKm(a: StopInput, b: StopInput): number | null {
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
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function parseMinutes(timeStr?: string): number {
  if (!timeStr) return 12 * 60
  const match = timeStr.match(/(\d{1,2}):(\d{2})/)
  if (!match) return 12 * 60
  return Number(match[1]) * 60 + Number(match[2])
}

/** Smart local fallback: nearest-neighbor if coordinates exist, else area+time grouping. */
function optimizeLocally(stops: StopInput[], reasonPrefix?: string): OptimizeResult {
  if (stops.length <= 2) {
    return {
      orderedIds: stops.map((s) => s.id),
      rationale: reasonPrefix
        ? `${reasonPrefix} 일정이 2곳 이하라 현재 순서를 유지했어요.`
        : '일정이 2곳 이하라 현재 동선이 이미 최적이에요.',
      source: 'local',
    }
  }

  const allHaveCoords = stops.every(
    (s) => typeof s.lat === 'number' && typeof s.lng === 'number'
  )

  if (allHaveCoords) {
    const remaining = [...stops].sort((a, b) => parseMinutes(a.time) - parseMinutes(b.time))
    const ordered: StopInput[] = [remaining.shift()!]
    while (remaining.length > 0) {
      const current = ordered[ordered.length - 1]!
      let bestIdx = 0
      let bestDist = Infinity
      for (let i = 0; i < remaining.length; i += 1) {
        const d = haversineKm(current, remaining[i]!) ?? Infinity
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      }
      ordered.push(remaining.splice(bestIdx, 1)[0]!)
    }
    const base = '가장 이른 첫 일정을 기준으로 가까운 장소 순(최단 거리 근접 이웃)으로 동선을 정리했어요.'
    return {
      orderedIds: ordered.map((s) => s.id),
      rationale: reasonPrefix ? `${reasonPrefix} ${base}` : base,
      source: 'local',
    }
  }

  // Group by normalized area preserving earliest time per area
  const byTime = [...stops].sort((a, b) => parseMinutes(a.time) - parseMinutes(b.time))
  const areaOrder: string[] = []
  const areaBuckets = new Map<string, StopInput[]>()
  for (const s of byTime) {
    const key = (s.area || '기타').trim().toLowerCase()
    if (!areaBuckets.has(key)) {
      areaBuckets.set(key, [])
      areaOrder.push(key)
    }
    areaBuckets.get(key)!.push(s)
  }

  const ordered: StopInput[] = []
  for (const key of areaOrder) {
    ordered.push(...(areaBuckets.get(key) ?? []))
  }
  const base = '시간 흐름과 같은 권역(동네)을 묶어 이동 횟수를 줄이는 방향으로 정리했어요.'
  return {
    orderedIds: ordered.map((s) => s.id),
    rationale: reasonPrefix ? `${reasonPrefix} ${base}` : base,
    source: 'local',
  }
}

function extractJsonObject(text: string): { orderedIds?: unknown; rationale?: unknown } | null {
  const trimmed = text.trim()
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenceMatch ? fenceMatch[1]!.trim() : trimmed
  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null
  }
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1))
  } catch {
    return null
  }
}

function reconcileIds(candidateIds: unknown, stops: StopInput[]): string[] {
  const validSet = new Set(stops.map((s) => s.id))
  const seen = new Set<string>()
  const result: string[] = []
  if (Array.isArray(candidateIds)) {
    for (const raw of candidateIds) {
      if (typeof raw === 'string' && validSet.has(raw) && !seen.has(raw)) {
        seen.add(raw)
        result.push(raw)
      }
    }
  }
  for (const s of stops) {
    if (!seen.has(s.id)) {
      result.push(s.id)
    }
  }
  return result
}

export default defineEventHandler(async (event): Promise<OptimizeResult> => {
  const body = await readBody<OptimizeBody>(event)
  const stops = Array.isArray(body?.stops) ? body.stops : []
  const city = typeof body?.city === 'string' ? body.city.trim() : '여행지'
  const dayNumber = typeof body?.dayNumber === 'number' ? body.dayNumber : 1

  if (stops.length < 2) {
    return {
      orderedIds: stops.map((s) => s.id),
      rationale: '최적화할 장소가 2곳 이상일 때 동선을 추천해 드려요.',
      source: 'local',
    }
  }

  const config = useRuntimeConfig(event)
  const apiKey = (config.openrouterApiKey || process.env.OPENROUTER_API_KEY || '').trim()

  if (!apiKey) {
    return optimizeLocally(
      stops,
      '서버에 OPENROUTER_API_KEY가 설정되지 않아 로컬 스마트 정렬을 적용했어요.'
    )
  }

  const compactStops = stops.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    time: s.time,
    area: s.area || '',
    memo: s.memo || '',
  }))

  const prompt = [
    `당신은 한국인 여행객을 위한 트리플(Triple) 스타일 여행 동선 플래너 AI입니다.`,
    `도시: ${city} / Day ${dayNumber}`,
    `아래 장소들의 이동 효율(같은 권역 묶기)과 시간대 흐름(아침→점심→오후→야경/저녁)을 고려해 최적의 방문 순서로 정렬하세요.`,
    `반드시 아래 JSON 형식으로만 답하세요 (다른 설명 없이 JSON만 출력):`,
    `{"orderedIds": ["id1", "id2", ...], "rationale": "왜 이 순서가 효율적인지 한국어 1~2문장으로 간결하게 설명"}`,
    `모든 장소 ID를 빠짐없이 정확히 한 번씩 포함해야 합니다.`,
    `장소 목록:`,
    JSON.stringify(compactStops),
  ].join('\n')

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'triplio',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [{ role: 'user', content: prompt }],
        // Generous token cap so free reasoning models still emit final JSON content
        max_tokens: 1500,
        temperature: 0.2,
      }),
    })

    if (!response.ok) {
      return optimizeLocally(
        stops,
        `AI 응답이 일시적으로 지연되어(HTTP ${response.status}) 로컬 스마트 정렬을 적용했어요.`
      )
    }

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content
    const servedModel = typeof data?.model === 'string' ? data.model : 'openrouter/free'

    if (typeof content !== 'string' || !content.trim()) {
      return optimizeLocally(
        stops,
        '무료 AI 모델 응답이 비어 있어 로컬 스마트 정렬을 대신 적용했어요.'
      )
    }

    const parsed = extractJsonObject(content)
    if (!parsed) {
      return optimizeLocally(
        stops,
        'AI 응답 형식을 해석하지 못해 로컬 스마트 정렬을 적용했어요.'
      )
    }

    const orderedIds = reconcileIds(parsed.orderedIds, stops)
    const rationale =
      typeof parsed.rationale === 'string' && parsed.rationale.trim()
        ? parsed.rationale.trim()
        : '권역과 시간대 흐름을 고려해 AI가 방문 순서를 최적화했어요.'

    return {
      orderedIds,
      rationale,
      source: 'openrouter',
      model: servedModel,
    }
  } catch {
    return optimizeLocally(
      stops,
      '네트워크 오류로 AI 동선 추천에 연결하지 못해 로컬 스마트 정렬을 적용했어요.'
    )
  }
})
