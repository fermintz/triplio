// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],

  app: {
    head: {
      htmlAttrs: { lang: 'ko' },
      title: 'triplio — 나만의 스마트 여행 동선 플래너',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content: '트리플 스타일의 깔끔한 여행 일정 관리 & AI 동선 최적화 플래너',
        },
      ],
    },
  },

  runtimeConfig: {
    // Server-side ONLY. Never expose OPENROUTER_API_KEY in runtimeConfig.public!
    openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
    public: {
      appName: 'triplio',
    },
  },

  colorMode: {
    preference: 'light',
  },

  icon: {
    serverBundle: {
      collections: ['lucide'],
    },
  },
})
