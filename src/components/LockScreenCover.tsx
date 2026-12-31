import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Layout'
import type { Lang } from '../types'

interface LockScreenCoverProps {
  lang: Lang
  onUnlock: () => void
}

export default function LockScreenCover({ lang, onUnlock }: LockScreenCoverProps) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isUnlocking, setIsUnlocking] = useState(false)
  const dragStartYRef = useRef<number | null>(null)
  const unlockedRef = useRef(false)

  const triggerUnlock = useCallback(() => {
    if (unlockedRef.current) return
    unlockedRef.current = true
    setIsDragging(false)
    setIsUnlocking(true)
    window.setTimeout(() => {
      onUnlock()
    }, 420)
  }, [onUnlock])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowUp' ||
        e.key === 'PageDown' ||
        e.key === ' ' ||
        e.key === 'Enter'
      ) {
        e.preventDefault()
        triggerUnlock()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [triggerUnlock])

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (isUnlocking) return
    dragStartYRef.current = e.clientY
    setIsDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || dragStartYRef.current === null || isUnlocking) return
    const delta = e.clientY - dragStartYRef.current
    // Only allow pulling upwards cleanly like unlocking a phone screen
    setDragOffsetY(Math.min(0, delta))
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || isUnlocking) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setIsDragging(false)
    dragStartYRef.current = null
    if (dragOffsetY < -85) {
      triggerUnlock()
    } else {
      setDragOffsetY(0)
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (isUnlocking) return
    if (e.deltaY > 12) {
      triggerUnlock()
    }
  }

  const translateStyle = isUnlocking
    ? 'translateY(-100%)'
    : `translateY(${dragOffsetY}px)`

  return (
    <div
      role="region"
      aria-label={t('वाणी-न्याय स्वागत स्क्रीन', 'VaniNyaya welcome cover')}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onWheel={handleWheel}
      style={{
        transform: translateStyle,
        transition: isDragging ? 'none' : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="fixed inset-0 z-50 flex h-screen w-screen touch-none select-none flex-col justify-between overflow-hidden bg-[#123D27] text-white cursor-grab active:cursor-grabbing"
    >
      <img
        src="/farmer.jpg"
        alt=""
        draggable={false}
        onError={(e) => {
          e.currentTarget.hidden = true
        }}
        className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-[74%_18%]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(18,61,39,0.92)_0%,rgba(18,61,39,0.72)_55%,rgba(18,61,39,0.58)_100%)] md:bg-[linear-gradient(90deg,#123D27_0%,#123D27_36%,rgba(18,61,39,0.88)_54%,rgba(18,61,39,0.12)_100%)]"
      />

      <div className="flex flex-1 items-center px-7 sm:px-14 lg:px-24">
        <div className="max-w-[580px] space-y-6">
          <div className="inline-flex w-fit items-center gap-2.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[13px] font-bold tracking-wider uppercase text-white/95 backdrop-blur-xs">
            <Icon name="speaker" size={16} />
            <span>
              {t('आवाज़-प्रथम कल्याण सहायता', 'VOICE-FIRST WELFARE ASSISTANCE')}
            </span>
          </div>

          <h1 className="text-[42px] font-extrabold leading-[1.06] tracking-tight text-white sm:text-[64px]">
            {t('सरकारी योजनाएँ,', 'Government schemes,')}
            <span className="block text-[#F2D28B]">
              {t('अब आसान।', 'made simple.')}
            </span>
          </h1>

          <p className="max-w-[460px] text-[19px] leading-relaxed text-white/90 sm:text-[22px]">
            {t(
              'योजनाएँ खोजें, अपनी पात्रता जाँचें और अपनी भाषा में आवेदन की सहायता पाएँ।',
              'Find schemes, check if you qualify, and get help applying — in your own language.',
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2.5 pb-7 pt-2">
        <button
          type="button"
          onClick={triggerUnlock}
          onPointerDown={(e) => e.stopPropagation()}
          className="flex flex-col items-center gap-2 rounded-full px-6 py-2 text-white/90 transition hover:text-white focus-visible:outline-white"
        >
          <span className="text-[14px] font-bold tracking-wide text-white/85">
            {t(
              'डैशबोर्ड खोलने के लिए ऊपर खींचें या स्क्रॉल करें',
              'Pull up or scroll to open VaniNyaya',
            )}
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-24 rounded-full bg-white/80 shadow-xs"
          />
        </button>
      </div>
    </div>
  )
}
