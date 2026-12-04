// Getting the app onto the home screen.
//
// Android browsers (Chrome, Edge, Samsung Internet) fire `beforeinstallprompt`
// when the app can be installed; we keep that event so a tap on our own
// Install button can open the system install box. iPhones have no such event:
// the only way is Share > Add to Home Screen, so there we show those steps.
// Browsers inside other apps (Facebook, Instagram, Android web views) cannot
// install at all, so there we ask people to open the link in their browser.

import { useEffect, useState } from 'react';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode =
  | 'prompt'    // Android with the install box ready
  | 'ios'       // iPhone or iPad: Share, then Add to Home Screen
  | 'manual'    // Android browser that gave no install event: use its menu
  | 'inapp'     // a browser inside another app: open in Chrome or Safari first
  | 'installed' // already running from the home screen
  | null;       // nothing to offer (a computer, or not known yet)

const K_DISMISSED = 'wp.install.dismissed';
const K_INSTALLED = 'wp.install.done';
const SNOOZE_MS = 14 * 24 * 3600 * 1000;

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

// Registered when this module loads (before the first render) so an early event is not missed.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own banner instead of the browser's mini bar
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    try { localStorage.setItem(K_INSTALLED, '1'); } catch { /* ignore */ }
    notify();
  });
}

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function platform() {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  // Facebook, Instagram, Line, TikTok, and plain Android web views ("; wv)").
  const inApp = /FBAN|FBAV|Instagram|Line\/|TikTok|; wv\)/i.test(ua);
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return { ios, android, inApp, touch };
}

function currentMode(): InstallMode {
  if (isStandalone()) return 'installed';
  const p = platform();
  if (!p.touch) return null; // the banner is for phones and tablets
  if (p.inApp) return 'inapp';
  if (deferred) return 'prompt';
  if (p.ios) return 'ios';
  if (p.android) return 'manual';
  return null;
}

/** Whether the user said "Not now" within the last two weeks, or already installed. */
function snoozed(): boolean {
  try {
    if (localStorage.getItem(K_INSTALLED)) return true;
    const at = Number(localStorage.getItem(K_DISMISSED) || 0);
    return Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

export function snoozeInstall() {
  try { localStorage.setItem(K_DISMISSED, String(Date.now())); } catch { /* ignore */ }
  notify();
}

/** Opens the system install box. Resolves true if the person installed. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null; // an event can only be used once
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') {
    try { localStorage.setItem(K_INSTALLED, '1'); } catch { /* ignore */ }
  }
  notify();
  return outcome === 'accepted';
}

/**
 * The install mode for this device, and whether the banner should show.
 * The banner waits a few seconds: the page settles, and on Android Chrome's
 * install event (which can come a moment after load) has time to arrive, so
 * 'manual' only shows when it really is not coming.
 */
export function useInstall(): { mode: InstallMode; showBanner: boolean } {
  const [, bump] = useState(0);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    const timer = window.setTimeout(() => setSettled(true), 4000);
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', f);
    return () => { listeners.delete(f); window.clearTimeout(timer); mq.removeEventListener?.('change', f); };
  }, []);
  const mode = currentMode();
  // Wait a moment before showing anything, so the page settles first.
  const ready = settled && (mode === 'prompt' || mode === 'ios' || mode === 'inapp' || mode === 'manual');
  return { mode, showBanner: ready && !snoozed() };
}
