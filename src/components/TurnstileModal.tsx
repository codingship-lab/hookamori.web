import { useEffect, useEffectEvent, useRef, useState } from 'react'

type TurnstileModalProps = {
  open: boolean
  reasons: string[]
  onVerified: () => Promise<void>
}

type VerificationState = 'loading' | 'ready' | 'verifying'

const TURNSTILE_SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || '1x00000000000000000000AA'

async function verifyTurnstileToken(token: string) {
  const endpoint = import.meta.env.VITE_TURNSTILE_VERIFY_ENDPOINT?.trim()

  if (!endpoint) {
    return token.length > 0
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token }),
  })

  if (!response.ok) {
    throw new Error('Turnstile verify request failed')
  }

  const payload = (await response.json()) as { success?: boolean }
  return payload.success === true
}

async function ensureTurnstileScript() {
  if (window.turnstile) {
    return
  }

  const existing = document.querySelector<HTMLScriptElement>(
    'script[data-turnstile-script="true"]',
  )

  if (existing) {
    await new Promise<void>((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('script error')), {
        once: true,
      })
    })
    return
  }

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.dataset.turnstileScript = 'true'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('script error'))
    document.head.append(script)
  })
}

export function TurnstileModal({
  open,
  reasons,
  onVerified,
}: TurnstileModalProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)

  const [verificationState, setVerificationState] =
    useState<VerificationState>('loading')
  const [error, setError] = useState<string | null>(null)

  const handleToken = useEffectEvent(async (token: string) => {
    try {
      setVerificationState('verifying')
      setError(null)

      const success = await verifyTurnstileToken(token)

      if (!success) {
        throw new Error('verification failed')
      }

      await onVerified()
    } catch {
      setVerificationState('ready')
      setError('Не удалось подтвердить проверку. Повторите попытку.')
      if (widgetIdRef.current) {
        window.turnstile?.reset(widgetIdRef.current)
      }
    }
  })

  useEffect(() => {
    if (!open) {
      return
    }

    let cancelled = false

    const mountTurnstile = async () => {
      try {
        setError(null)
        setVerificationState('loading')
        await ensureTurnstileScript()

        if (cancelled || !containerRef.current || !window.turnstile) {
          return
        }

        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current)
          widgetIdRef.current = null
        }

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          appearance: 'always',
          callback: (token: string) => {
            void handleToken(token)
          },
          'error-callback': () => {
            setVerificationState('ready')
            setError('Виджет Cloudflare Turnstile вернул ошибку.')
          },
          'expired-callback': () => {
            setVerificationState('ready')
            setError('Сессия проверки истекла. Подтвердите заново.')
          },
        })

        setVerificationState('ready')
      } catch {
        setVerificationState('ready')
        setError('Не удалось загрузить Cloudflare Turnstile.')
      }
    }

    void mountTurnstile()

    return () => {
      cancelled = true
      if (widgetIdRef.current) {
        window.turnstile?.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [open])

  if (!open) {
    return null
  }

  const hasVerifyEndpoint = Boolean(
    import.meta.env.VITE_TURNSTILE_VERIFY_ENDPOINT?.trim(),
  )

  return (
    <div className="turnstile-modal" role="dialog" aria-modal="true">
      <section className="turnstile-card">
        <p className="turnstile-card__eyebrow">Cloudflare Turnstile Challenge</p>
        <h2>Подтвердите, что вы посетитель</h2>
        <p className="turnstile-card__copy">
          Защитный шлюз запросил дополнительную проверку из-за сетевых или
          поведенческих сигналов. После подтверждения сайт продолжит
          перенаправление автоматически.
        </p>

        {reasons.length > 0 ? (
          <ul className="reason-list">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}

        <div className="turnstile-slot">
          <div ref={containerRef} />
          {verificationState === 'loading' ? (
            <span className="turnstile-slot__placeholder">Загрузка виджета...</span>
          ) : null}
        </div>

        {error ? <p className="turnstile-error">{error}</p> : null}
        {!hasVerifyEndpoint ? (
          <p className="turnstile-footnote">
            Серверная валидация токена не настроена. Для production укажите
            `VITE_TURNSTILE_VERIFY_ENDPOINT`.
          </p>
        ) : null}
      </section>
    </div>
  )
}
