/**
 * Minimal Web Audio API interaction sound synthesizer for ProofDesk.
 * - Zero external audio libraries or network assets.
 * - Muted by default and only triggered by explicit user gestures.
 */

const STORAGE_KEY = "proofdesk-sound-enabled";

export function loadSoundPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // ignore storage restrictions
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  return new AudioCtx();
}

function playTone(
  frequency: number,
  durationMs: number,
  gainPeak: number,
  endFrequency?: number,
  delayMs = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delayMs / 1000;
    const end = start + durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, start);
    if (endFrequency != null) {
      osc.frequency.exponentialRampToValueAtTime(endFrequency, end);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.02);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    ctx.close().catch(() => {});
  }
}

/** Soft ascending pulse when microphone / dock activates. */
export function playActivateSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(440, 110, 0.045, 587.33);
}

/** Subtle crisp confirmation when an action executes on the workspace. */
export function playConfirmSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 85, 0.035, 659.25);
}

/** Gentle two-note completion chime. */
export function playCompleteSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 95, 0.03, undefined, 0);
  playTone(659.25, 130, 0.028, undefined, 75);
}
