import { useEffect, useState } from 'react'

function readMediaMatch(query: string, defaultValue: boolean): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return defaultValue
  }
  return window.matchMedia(query).matches
}

export function useMediaQuery(query: string, defaultValue = false): boolean {
  const [matches, setMatches] = useState<boolean>(() => readMediaMatch(query, defaultValue))

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }

    const media = window.matchMedia(query)
    setMatches(media.matches)

    const onChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches)
    }

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    }

    // Fallback for older Safari (< 14)
    if (typeof media.addListener === 'function') {
      media.addListener(onChange)
      return () => media.removeListener(onChange)
    }
  }, [query])

  return matches
}

export function useIsMobileViewport(): boolean {
  return useMediaQuery('(max-width: 767px)', false)
}

export function useIsTouchDevice(): boolean {
  return useMediaQuery('(hover: none), (pointer: coarse)', false)
}

export function useIsCompactChart(): boolean {
  const isMobile = useIsMobileViewport()
  const isTouch = useIsTouchDevice()
  return isMobile || isTouch
}
