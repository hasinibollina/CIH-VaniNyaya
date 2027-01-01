import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ERROR_CATALOG } from '../data/mockData'
import type { ErrorCode, Lang, ScreenId } from '../types'

const ICON_PATHS: Record<string, string> = {
  back: 'M19 12H5m6-6-6 6 6 6',
  speaker: 'M3 9h4l5-4v14l-5-4H3z M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12',
  home: 'M3 10l9-7 9 7v10H3z M9 20v-6h6v6',
  apps: 'M9 5H5v16h14V5h-4 M9 3h6v5H9z M9 13h6m-6 4h6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.9.4-1 .9-1 1.7m0 3h.01',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3m-4 0h8',
  doc: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
  check: 'm4 12 5 5L20 6',
  cross: 'M6 6l12 12M18 6 6 18',
  warn: 'M12 3 2 20h20L12 3z M12 9v5m0 4h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  phone: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z',
  shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0z m-1 5 5 5',
  location: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14 21 3',
  leaf: 'M20 4C8 3 4 8 5 15c1 6 15 8 15-11z M4 21 15 10',
  brief: 'M3 7h18v14H3z M8 7V4h8v3',
  lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
  offline: 'M1 1l22 22 M16.72 11.06A10.94 10.94 0 0 1 19 12.55 M5 12.55a10.94 10.94 0 0 1 5.17-2.39 M10.71 5.05A16 16 0 0 1 22.58 9 M1.42 9a15.91 15.91 0 0 1 4.7-2.88 M8.53 16.11a6 6 0 0 1 6.95 0 M12 20h.01',
}

export function Icon({ name, size = 24 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={ICON_PATHS[name] ?? ICON_PATHS.help} />
    </svg>
  )
}

export const BTN_PRIMARY =
  'flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[12px] bg-vn-green px-5 py-3 text-[20px] font-bold text-white active:opacity-90 disabled:cursor-not-allowed disabled:opacity-45'

export const BTN_SECONDARY =
  'flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[12px] border-2 border-vn-green bg-white px-5 py-3 text-[20px] font-bold text-vn-green active:bg-vn-green-soft disabled:cursor-not-allowed disabled:opacity-45'

export const BTN_DANGER =
  'flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[12px] bg-vn-red px-5 py-3 text-[20px] font-bold text-white active:opacity-90'

export const CARD_CLASS =
  'rounded-[12px] border-2 border-vn-border bg-white p-5'

export const INPUT_CLASS =
  'min-h-[56px] w-full rounded-[12px] border-2 border-vn-border bg-white px-4 py-3 text-[20px] text-vn-text placeholder:text-vn-muted'

export function TopBar({
  title,
  showBack,
  onBack,
  onSpeak,
  lang,
}: {
  title: string
  showBack: boolean
  onBack?: () => void
  onSpeak: () => void
  lang: Lang
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  return (
    <header className="sticky top-0 z-30 border-b-2 border-vn-border bg-vn-green px-4 py-3 text-white">
      <div className="mx-auto flex max-w-[480px] items-center justify-between gap-3">
        {showBack && onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-[12px] border border-white/40 bg-white/10 px-3 py-2 text-[16px] font-bold text-white"
          >
            <Icon name="back" size={20} />
            <span>{t('वापस', 'Back')}</span>
          </button>
        ) : (
          <div className="min-w-[48px]" aria-hidden="true" />
        )}

        <h1 className="min-w-0 flex-1 text-center text-[20px] font-bold leading-snug text-white">
          {title}
        </h1>

        <button
          type="button"
          onClick={onSpeak}
          className="flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-[12px] border border-white/40 bg-white/10 px-3 py-2 text-[16px] font-bold text-white"
        >
          <Icon name="speaker" size={20} />
          <span>{t('सुनें', 'Listen')}</span>
        </button>
      </div>
    </header>
  )
}

export function BottomBar({
  active,
  onNavigate,
  lang,
}: {
  active: ScreenId
  onNavigate: (s: ScreenId) => void
  lang: Lang
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const items: Array<{ id: ScreenId; icon: string; hi: string; en: string }> = [
    { id: 'home', icon: 'home', hi: 'घर', en: 'Home' },
    { id: 'applications', icon: 'apps', hi: 'मेरे आवेदन', en: 'My applications' },
    { id: 'help', icon: 'help', hi: 'मदद', en: 'Help' },
  ]
  return (
    <nav
      aria-label={t('मुख्य नेविगेशन', 'Main navigation')}
      className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-vn-border bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
    >
      <div className="mx-auto grid max-w-[480px] grid-cols-3 gap-3">
        {items.map((item) => {
          const isCurrent = active === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-[12px] px-2 py-1.5 text-[16px] font-bold ${
                isCurrent
                  ? 'bg-vn-green text-white'
                  : 'bg-vn-bg text-vn-text border border-vn-border'
              }`}
            >
              <Icon name={item.icon} size={22} />
              <span className="leading-tight">{t(item.hi, item.en)}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function TaskStepStrip({
  currentStep,
  lang,
  onHelp,
}: {
  currentStep: 1 | 2 | 3 | 4
  lang: Lang
  onHelp: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const steps = [
    { num: 1, hi: 'बोलें', en: 'Speak' },
    { num: 2, hi: 'कागज़', en: 'Papers' },
    { num: 3, hi: 'जाँचें', en: 'Check' },
    { num: 4, hi: 'आवेदन', en: 'Apply' },
  ]
  return (
    <div className="border-b-2 border-vn-border bg-white px-4 py-2.5">
      <div className="mx-auto flex max-w-[480px] items-center justify-between gap-2">
        <ol className="flex flex-1 items-center gap-1.5" aria-label={t('कदम', 'Steps')}>
          {steps.map((s) => {
            const done = s.num < currentStep
            const active = s.num === currentStep
            return (
              <li
                key={s.num}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-[8px] px-1.5 py-1 text-[16px] font-bold ${
                  active
                    ? 'bg-vn-green text-white'
                    : done
                      ? 'bg-vn-green-soft text-vn-green border border-vn-green'
                      : 'bg-vn-bg text-vn-muted border border-vn-border'
                }`}
              >
                {done && <Icon name="check" size={16} />}
                <span>{t(s.hi, s.en)}</span>
              </li>
            )
          })}
        </ol>
        <button
          type="button"
          onClick={onHelp}
          className="flex min-h-[48px] shrink-0 items-center gap-1 rounded-[12px] border-2 border-vn-green bg-white px-3 py-1.5 text-[16px] font-bold text-vn-green"
        >
          <Icon name="help" size={18} />
          <span>{t('मदद', 'Help')}</span>
        </button>
      </div>
    </div>
  )
}

export function ErrorNotice({
  code,
  lang,
  onRetry,
  secondaryLabel,
  onSecondary,
}: {
  code: ErrorCode
  lang: Lang
  onRetry?: () => void
  secondaryLabel?: string
  onSecondary?: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const item = ERROR_CATALOG[code]
  return (
    <div
      role="alert"
      className="rounded-[12px] border-2 border-vn-red bg-vn-red-soft p-4 text-vn-text"
    >
      <div className="flex items-start gap-3">
        <span className="mt-1 text-vn-red">
          <Icon name="warn" size={24} />
        </span>
        <div className="flex-1 space-y-3">
          <p className="text-[18px] font-bold text-vn-red">{t(item.hi, item.en)}</p>
          <div className="flex flex-col gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className={BTN_SECONDARY}
              >
                {t(item.actionHi, item.actionEn)}
              </button>
            )}
            {secondaryLabel && onSecondary && (
              <button
                type="button"
                onClick={onSecondary}
                className={BTN_SECONDARY}
              >
                {secondaryLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export function OfflineBanner({
  lang,
  onRetry,
}: {
  lang: Lang
  onRetry: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const msg = ERROR_CATALOG.offline
  return (
    <div
      role="status"
      className="border-b-2 border-vn-red bg-vn-red-soft px-4 py-3 text-vn-text"
    >
      <div className="mx-auto flex max-w-[480px] flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 text-vn-red">
            <Icon name="offline" size={22} />
          </span>
          <p className="text-[16px] font-bold text-vn-red">{t(msg.hi, msg.en)}</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] border-2 border-vn-red bg-white px-4 py-2 text-[16px] font-bold text-vn-red"
        >
          {t(msg.actionHi, msg.actionEn)}
        </button>
      </div>
    </div>
  )
}

export function LoadingCard({
  icon,
  message,
  actionLabel,
  onAction,
}: {
  icon: string
  message: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${CARD_CLASS} flex flex-col items-center gap-5 py-10 text-center`}
    >
      <div className="grid size-20 place-items-center rounded-full bg-vn-green-soft text-vn-green">
        <Icon name={icon} size={40} />
      </div>
      <p className="text-[22px] font-bold text-vn-text">{message}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className={BTN_SECONDARY}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5"
    >
      <div className="w-full max-w-[440px] rounded-[12px] border-2 border-vn-border bg-white p-5">
        <h2 id="confirm-modal-title" className="text-[24px] font-bold text-vn-text">
          {title}
        </h2>
        <p className="mt-3 text-[18px] text-vn-muted">{message}</p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onConfirm}
            className={danger ? BTN_DANGER : BTN_PRIMARY}
          >
            {confirmLabel}
          </button>
          <button type="button" onClick={onCancel} className={BTN_SECONDARY}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function SearchableSelect({
  label,
  options,
  value,
  onChange,
  lang,
  notListedLabel,
  onNotListed,
  disabled,
}: {
  label: string
  options: string[]
  value: string
  onChange: (val: string) => void
  lang: Lang
  notListedLabel?: string
  onNotListed?: () => void
  disabled?: boolean
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [search, setSearch] = useState('')
  const showSearch = options.length > 4

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.toLowerCase().includes(q))
  }, [options, search])

  return (
    <div className="space-y-2">
      <label className="block text-[18px] font-bold text-vn-text">{label}</label>
      {showSearch && !disabled && (
        <div className="relative">
          <span className="pointer-events-none absolute top-4 left-3.5 text-vn-muted">
            <Icon name="search" size={20} />
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('नाम लिखकर खोजें…', 'Type to search…')}
            aria-label={t(`${label} खोजें`, `Search ${label}`)}
            className={`${INPUT_CLASS} pl-11`}
          />
        </div>
      )}
      <select
        disabled={disabled}
        value={value}
        onChange={(e) => {
          if (e.target.value === '__NOT_LISTED__' && onNotListed) {
            onNotListed()
          } else {
            onChange(e.target.value)
          }
        }}
        className={INPUT_CLASS}
      >
        <option value="">{t('चुनें…', 'Select…')}</option>
        {filtered.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        {notListedLabel && (
          <option value="__NOT_LISTED__">{notListedLabel}</option>
        )}
      </select>
    </div>
  )
}

export function VoiceFieldButton({
  listening,
  onToggle,
  lang,
}: {
  listening: boolean
  onToggle: () => void
  lang: Lang
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-vn-marigold px-4 py-2 text-[16px] font-bold text-vn-text"
    >
      <Icon name="mic" size={20} />
      <span>
        {listening
          ? t('सुनना रोकें', 'Stop')
          : t('बोलकर भरें', 'Speak')}
      </span>
    </button>
  )
}

export function FixedBottomAction({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-5 mt-6 border-t-2 border-vn-border bg-vn-bg px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
      {children}
    </div>
  )
}
