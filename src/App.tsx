import { Suspense, lazy, startTransition, useEffect, useMemo, useState } from 'react'
import './App.css'
import { evaluateVisitor, type VisitorAssessment } from './lib/visitorRisk'

const BackgroundScene = lazy(async () => {
  const module = await import('./components/BackgroundScene')
  return { default: module.BackgroundScene }
})

const TurnstileModal = lazy(async () => {
  const module = await import('./components/TurnstileModal')
  return { default: module.TurnstileModal }
})

type FlowState = 'screening' | 'challenge' | 'verified' | 'redirecting'

const REDIRECT_URL =
  import.meta.env.VITE_REDIRECT_URL?.trim() || 'https://example.com'

const REDIRECT_DELAY_MS = Number(import.meta.env.VITE_REDIRECT_DELAY_MS ?? 1400)

const SCREENING_STEPS = [
  'Анализируем JavaScript-сигналы браузера',
  'Проверяем репутацию IP-адреса',
  'Сверяем публичные VPN и прокси-маршруты',
  'Готовим безопасный канал перенаправления',
]

function App() {
  const [flow, setFlow] = useState<FlowState>('screening')
  const [detail, setDetail] = useState(SCREENING_STEPS[0])
  const [assessment, setAssessment] = useState<VisitorAssessment | null>(null)
  const [progressStep, setProgressStep] = useState(0)
  const visibleDetail =
    flow === 'screening' ? SCREENING_STEPS[progressStep] : detail

  useEffect(() => {
    let disposed = false
    const progressTimer = window.setInterval(() => {
      setProgressStep((current) => (current + 1) % SCREENING_STEPS.length)
    }, 1400)

    const inspect = async () => {
      const result = await evaluateVisitor()
      if (disposed) {
        return
      }

      startTransition(() => {
        setAssessment(result)
      })

      if (result.requiresChallenge) {
        setFlow('challenge')
        setDetail('Нужна дополнительная проверка посетителя')
        window.clearInterval(progressTimer)
        return
      }

      window.clearInterval(progressTimer)
      setFlow('verified')
      setDetail('Запрос подтвержден')
    }

    void inspect()

    return () => {
      disposed = true
      window.clearInterval(progressTimer)
    }
  }, [])

  useEffect(() => {
    if (flow !== 'verified') {
      return
    }

    const redirectTimer = window.setTimeout(() => {
      setFlow('redirecting')
      setDetail('Перенаправление готово')
    }, 650)

    const navigationTimer = window.setTimeout(() => {
      window.location.replace(REDIRECT_URL)
    }, 650 + REDIRECT_DELAY_MS)

    return () => {
      window.clearTimeout(redirectTimer)
      window.clearTimeout(navigationTimer)
    }
  }, [flow])

  const challengeReasons = useMemo(() => {
    if (!assessment) {
      return []
    }

    return assessment.reasons.slice(0, 3)
  }, [assessment])

  const statusCards = useMemo(
    () => [
      {
        label: 'JS detections',
        value:
          assessment?.browser.requiresChallenge || flow === 'challenge'
            ? 'suspicious'
            : 'clear',
      },
      {
        label: 'Network reputation',
        value: assessment?.networkLabel ?? 'pending',
      },
      {
        label: 'Redirect channel',
        value: flow === 'redirecting' ? 'armed' : 'queued',
      },
    ],
    [assessment, flow],
  )

  return (
    <main className="app-shell">
      <Suspense fallback={null}>
        <BackgroundScene />
      </Suspense>
      <div className="grid-overlay" aria-hidden="true" />

      <section className="centerpiece">
        <div className="status-panel">
          <div className="status-panel__topline">
            <span className="status-pulse" aria-hidden="true" />
            <span className="status-text">{visibleDetail}</span>
          </div>

          <div className="spinner" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>

          <div className="headline-block">
            <h1>Обрабатываем ваш запрос, пожалуйста подождите...</h1>
            <p className="subtext">
              Все отлично, сейчас мы перенаправим вас на сайт.
            </p>
          </div>

          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={SCREENING_STEPS.length}
            aria-valuenow={progressStep + 1}
          >
            <div
              className="progress-track__fill"
              style={{
                width: `${((progressStep + 1) / SCREENING_STEPS.length) * 100}%`,
              }}
            />
          </div>

          <div className="status-grid">
            {statusCards.map((card) => (
              <article className="status-card" key={card.label}>
                <span className="status-card__label">{card.label}</span>
                <strong className="status-card__value">{card.value}</strong>
              </article>
            ))}
          </div>

          {assessment?.ip ? (
            <p className="network-caption">
              Source IP: {assessment.ip}
              {assessment.country ? ` · ${assessment.country}` : ''}
            </p>
          ) : null}
        </div>

        <div className="protection-box">DDoS protection by Hookamori</div>
      </section>

      <Suspense fallback={null}>
        <TurnstileModal
          open={flow === 'challenge'}
          reasons={challengeReasons}
          onVerified={async () => {
            setFlow('verified')
            setDetail('Запрос подтвержден')
          }}
        />
      </Suspense>
    </main>
  )
}

export default App
