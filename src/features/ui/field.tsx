import { useId, type ComponentProps, type ReactNode } from 'react'
import { cx } from './cx'

export const inputClass =
  'block w-full min-h-14 rounded-field bg-sheet px-4 py-3 text-base text-ink placeholder:text-ink-soft/80 focus-visible:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pine aria-invalid:ring-2 aria-invalid:ring-inset aria-invalid:ring-danger'

type FieldProps = {
  label: string
  hint?: ReactNode
  error?: string
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode
}

export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-display text-[13px] font-bold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-ink-soft">
          {hint}
        </p>
      )}
      {children({ id, 'aria-describedby': described || undefined, 'aria-invalid': error ? true : undefined })}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cx(inputClass, className)} {...rest} />
}

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea className={cx(inputClass, 'min-h-24', className)} {...rest} />
}

export function Select({ className, ...rest }: ComponentProps<'select'>) {
  return <select className={cx(inputClass, 'pr-9', className)} {...rest} />
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'ok' | 'danger'; children: ReactNode }) {
  const look = { info: 'bg-pine-wash text-ink', ok: 'bg-ok-wash text-ok', danger: 'bg-danger-wash text-danger' }[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('rounded-field px-4 py-3', look)}>
      {children}
    </div>
  )
}
