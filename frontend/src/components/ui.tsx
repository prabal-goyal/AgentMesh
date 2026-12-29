import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { ErrorText } from '../lib/errors'
import { ROLES } from '../lib/roles'
import type { NodeType } from '../types/workflow'

const BUTTON_STYLES = {
  primary:   'bg-brand text-white hover:bg-brand-dark',
  secondary: 'border border-line bg-white text-ink hover:border-brand hover:text-brand',
  quiet:     'text-muted hover:bg-surface hover:text-ink',
  danger:    'border border-danger/30 bg-white text-danger hover:bg-danger-soft',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: keyof typeof BUTTON_STYLES
}

export function Button({ look = 'secondary', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold
        whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-45
        ${BUTTON_STYLES[look]} ${className}`}
      {...props}
    />
  )
}

export const FIELD_CLASS =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink transition-colors hover:border-[#b4c6be] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

// Three points and the lines between them: a small team passing work along.
export function Logo() {
  return (
    <span className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-ink">
      <svg viewBox="0 0 24 24" className="size-6 text-brand" aria-hidden="true">
        <path d="M5 18 12 6l7 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="5" cy="18" r="3.2" fill="currentColor" />
        <circle cx="12" cy="6" r="3.2" fill="currentColor" />
        <circle cx="19" cy="18" r="3.2" fill="currentColor" />
      </svg>
      AgentMesh
    </span>
  )
}

export function AppHeader({ onHome, children }: { onHome?: () => void; children?: ReactNode }) {
  return (
    <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-white px-4 py-2 sm:px-6">
      {onHome
        ? <button type="button" onClick={onHome} aria-label="AgentMesh home" className="rounded-md"><Logo /></button>
        : <Logo />}
      {children}
    </header>
  )
}

const ROLE_PATHS: Record<NodeType, ReactNode> = {
  research:    <><circle cx="9" cy="9" r="5" /><path d="m13 13 4 4" /></>,
  writer:      <path d="m4 16 .8-3.6L13.2 4l2.8 2.8-8.4 8.4L4 16ZM11.5 5.7l2.8 2.8" />,
  critic:      <path d="m4 10.5 4 4 8-9" />,
  custom:      <path d="M4 6h7m4 0h1M4 14h1m4 0h7M13 4v4M7 12v4" />,
  conditional: <path d="M4 10h4l4-5h4M8 10l4 5h4" />,
}

export function RoleBadge({ type, className = 'size-9' }: { type: NodeType; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${ROLES[type].badge} ${className}`}>
      <svg viewBox="0 0 20 20" className="size-[55%]" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ROLE_PATHS[type]}
      </svg>
    </span>
  )
}

export function ErrorNotice({ error, children }: { error: ErrorText; children?: ReactNode }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3.5 text-left">
      <p className="text-[15px] font-semibold text-danger">{error.title}</p>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-ink">{error.detail}</p>
      {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function ReportLink() {
  return (
    <a href="https://tally.so/r/Xxkybe" target="_blank" rel="noreferrer"
      className="rounded text-sm text-muted underline decoration-line underline-offset-4 hover:text-brand hover:decoration-brand">
      Report a problem
    </a>
  )
}
