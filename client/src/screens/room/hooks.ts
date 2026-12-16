import { useEffect, useState } from 'react'

export function useStepper(last: number, stepMs: number) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (step >= last) return
    const t = setTimeout(() => setStep((s) => s + 1), stepMs)
    return () => clearTimeout(t)
  }, [step, last, stepMs])
  return step
}

export function useTicker(stepMs: number) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), stepMs)
    return () => clearInterval(id)
  }, [stepMs])
  return tick
}

export function useCountdown(deadlineAt: number | null): number | null {
  useTicker(250)
  if (deadlineAt === null) return null
  return Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1000))
}
