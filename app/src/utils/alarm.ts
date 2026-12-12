let context: AudioContext | undefined
export function wakeAudio() {
  if (!window.AudioContext) return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => undefined)
  } catch {
    context = undefined
  }
}
export function playAlarm(volume: number) {
  wakeAudio()
  const ctx = context
  if (!ctx || !volume) return
  for (const [index, freq] of [659, 880, 987].entries()) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const start = ctx.currentTime + 0.21 * index
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.45), start + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.46)
    osc.frequency.value = freq
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.48)
  }
}
