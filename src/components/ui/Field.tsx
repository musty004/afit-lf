import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

const control = 'block w-full rounded-lg border bg-surface px-3.5 py-2.5 text-[16px] text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-paper';

interface Wrap { label: string; hint?: ReactNode; error?: string; optional?: boolean; children: (p: { id: string; describedBy?: string; invalid: boolean }) => ReactNode; className?: string }

export function Field({ label, hint, error, optional, children, className = '' }: Wrap) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold text-ink">
        {label}{optional && <span className="ml-1.5 font-normal text-muted">(optional)</span>}
      </label>
      {hint && <p id={hintId} className="-mt-0.5 mb-2 text-sm text-muted">{hint}</p>}
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error && <p id={errId} className="mt-1.5 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

type TextProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> & { label: string; hint?: ReactNode; error?: string; optional?: boolean };
export function TextField({ label, hint, error, optional, className, ...rest }: TextProps) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined}
          className={`${control} ${invalid ? 'border-danger' : 'border-line'}`} {...rest} />
      )}
    </Field>
  );
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'children'> & { label: string; hint?: ReactNode; error?: string; optional?: boolean; showCount?: boolean };
export function TextArea({ label, hint, error, optional, className, showCount, ...rest }: AreaProps) {
  const len = String(rest.value ?? '').length;
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {({ id, describedBy, invalid }) => (
        <>
          <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} rows={4}
            className={`${control} ${invalid ? 'border-danger' : 'border-line'} resize-y`} {...rest} />
          {showCount && rest.maxLength && <p className="mt-1 text-right text-xs text-muted">{len}/{rest.maxLength}</p>}
        </>
      )}
    </Field>
  );
}

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & { label: string; hint?: ReactNode; error?: string; optional?: boolean; children: ReactNode };
export function SelectField({ label, hint, error, optional, className, children, ...rest }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined}
          className={`${control} ${invalid ? 'border-danger' : 'border-line'} appearance-auto`} {...rest}>
          {children}
        </select>
      )}
    </Field>
  );
}

export function Checkbox({ label, error, checked, onChange, id: given }: { label: ReactNode; error?: string; checked: boolean; onChange: (v: boolean) => void; id?: string }) {
  const auto = useId();
  const id = given ?? auto;
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-[15px]">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
          aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-err` : undefined}
          className="mt-0.5 h-5 w-5 shrink-0 rounded border-line accent-brand" />
        <span>{label}</span>
      </label>
      {error && <p id={`${id}-err`} className="mt-1.5 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

/** Hidden field that only bots fill in. */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
      <label>Website<input tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} name="website" /></label>
    </div>
  );
}
