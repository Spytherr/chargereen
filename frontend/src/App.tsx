import { useEffect, useState } from 'react'

type Status = 'checking' | 'online' | 'unavailable'
const labels: Record<Status, string> = {
  checking: 'Checking connection…',
  online: 'Connected',
  unavailable: 'Unable to reach the service',
}

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5080').replace(/\/+$/, '')

export default function App() {
  const [status, setStatus] = useState<Status>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])

    async function checkHealth() {
      try {
        const response = await fetch(`${apiBase}/health`, { signal, cache: 'no-store' })
        const healthy = response.ok && (await response.json())?.status === 'healthy'
        if (!controller.signal.aborted) setStatus(healthy ? 'online' : 'unavailable')
      } catch {
        if (!controller.signal.aborted) setStatus('unavailable')
      }
    }

    void checkHealth()
    return () => controller.abort()
  }, [attempt])

  return (
    <main>
      <header className="brand">Chargereen</header>
      <section aria-labelledby="status-title">
        <h1 id="status-title">Service status</h1>
        <div className="panel">
          <div>
            <h2>API connection</h2>
            <p role="status" className={`status ${status}`}>{labels[status]}</p>
          </div>
          <button disabled={status === 'checking'} onClick={() => {
            setStatus('checking')
            setAttempt(number => number + 1)
          }}>{status === 'unavailable' ? 'Try again' : 'Check again'}</button>
        </div>
      </section>
    </main>
  )
}
