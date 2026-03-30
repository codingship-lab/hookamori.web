/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_IP_INTEL_ENDPOINT?: string
  readonly VITE_REDIRECT_DELAY_MS?: string
  readonly VITE_REDIRECT_URL?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
  readonly VITE_TURNSTILE_VERIFY_ENDPOINT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

type TurnstileRenderOptions = {
  sitekey: string
  theme?: 'light' | 'dark' | 'auto'
  appearance?: 'always' | 'execute' | 'interaction-only'
  callback?: (token: string) => void
  'error-callback'?: () => void
  'expired-callback'?: () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  remove: (widgetId: string) => void
  reset: (widgetId: string) => void
}

interface Window {
  turnstile?: TurnstileApi
}
