// Shared building blocks for every screen. They match the mockups and handle the
// accessibility details (labels, pressed state, error text) so screens don't have to.

import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Alert, Check, ChevronLeft, Trash } from './icons';

// ---- Layout -----------------------------------------------------------------

export function Screen({ children, home }: { children: ComponentChildren; home?: boolean }) {
  return <main class={home ? 'screen screen--home' : 'screen'}>{children}</main>;
}

/** "‹ Home", "‹ Cancel", "‹ My day" at the top of a screen. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <a class="back-link" href={to}>
      <ChevronLeft color="var(--primary)" />
      {label}
    </a>
  );
}

/** Big title, the date/time line under it, and a "Change date" link on the right. */
export function ScreenTitle({
  title, sub, action,
}: { title: string; sub?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <div class="screen-title">
      <h1>{title}</h1>
      {(sub || action) && (
        <div class="screen-title__row">
          <div class="screen-title__sub">{sub}</div>
          {action}
        </div>
      )}
    </div>
  );
}

export function Card({ children, tight, class: cls }: { children: ComponentChildren; tight?: boolean; class?: string }) {
  return <section class={['card', tight && 'card--tight', cls].filter(Boolean).join(' ')}>{children}</section>;
}

// ---- Choice buttons -------------------------------------------------------------

export interface ChoiceOption<T> {
  value: T;
  label: ComponentChildren;
  /** Needed when label isn't plain text. */
  ariaLabel?: string;
}

interface ChoiceGroupBase<T> {
  question: ComponentChildren;
  /** Hide the question visually (it's still read aloud). */
  hideQuestion?: boolean;
  questionClass?: string;
  options: ChoiceOption<T>[];
  /** Number of grid columns, or "wrap" for pills that flow onto new lines. */
  columns?: number | 'wrap';
  /** Extra class for each button, e.g. "choice--sm". */
  choiceClass?: string;
  gapSm?: boolean;
  error?: string;
  trailing?: ComponentChildren;
}

/** Pick one. Each option is a button with aria-pressed. */
export function ChoiceGroup<T extends string | number | boolean>({
  value, onChange, ...rest
}: ChoiceGroupBase<T> & { value: T | undefined; onChange: (v: T) => void }) {
  return (
    <ChoiceGrid {...rest} isOn={(v) => v === value} onTap={(v) => onChange(v)} />
  );
}

/** Pick any number (food tags). */
export function MultiChoiceGroup<T extends string>({
  values, onChange, ...rest
}: ChoiceGroupBase<T> & { values: T[]; onChange: (v: T[]) => void }) {
  return (
    <ChoiceGrid
      {...rest}
      isOn={(v) => values.includes(v)}
      onTap={(v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])}
    />
  );
}

function ChoiceGrid<T extends string | number | boolean>({
  question, hideQuestion, questionClass = 'question', options, columns = 2, choiceClass, gapSm, error, trailing,
  isOn, onTap,
}: ChoiceGroupBase<T> & { isOn: (v: T) => boolean; onTap: (v: T) => void }) {
  const qid = useId();
  const eid = useId();
  return (
    <div class="field-group" role="group" aria-labelledby={qid} aria-describedby={error ? eid : undefined}>
      <div id={qid} class={hideQuestion ? 'sr-only' : questionClass}>{question}</div>
      <div
        class={['choices', gapSm && 'choices--gap-sm', columns === 'wrap' && 'choices--wrap'].filter(Boolean).join(' ')}
        style={columns === 'wrap' ? undefined : { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {options.map((o) => (
          <button
            type="button"
            key={String(o.value)}
            class={['choice', choiceClass].filter(Boolean).join(' ')}
            aria-pressed={isOn(o.value) ? 'true' : 'false'}
            aria-label={o.ariaLabel}
            onClick={() => onTap(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {trailing}
      {error && <FieldError id={eid}>{error}</FieldError>}
    </div>
  );
}

// ---- Inputs -----------------------------------------------------------------------

export function FieldError({ id, children }: { id?: string; children: ComponentChildren }) {
  return (
    <div class="field-error" id={id} role="alert">
      <Alert color="var(--danger-text)" />
      <span>{children}</span>
    </div>
  );
}

/** Turn what was typed into a number, or undefined if blank or not a number. */
export function parseNum(s: string): number | undefined {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * A big number box. Uses a text input with a number keypad, which behaves better
 * than type="number" (no scroll-wheel changes, keeps "0." while typing).
 */
export function NumberField({
  label, value, onInput, decimal, placeholder, error, labelAlign = 'center',
}: {
  label: string;
  value: string;
  onInput: (v: string) => void;
  decimal?: boolean;
  placeholder?: string;
  error?: string;
  labelAlign?: 'center' | 'start';
}) {
  const id = useId();
  const eid = useId();
  return (
    <div class="number-field">
      <label for={id} class={labelAlign === 'start' ? 'number-field__label number-field__label--start' : 'number-field__label'}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        pattern={decimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? eid : undefined}
        onInput={(e) => onInput((e.currentTarget as HTMLInputElement).value)}
      />
      {error && <FieldError id={eid}>{error}</FieldError>}
    </div>
  );
}

export function TextField({
  label, value, onInput, placeholder, multiline, type = 'text', error, autoComplete, large,
}: {
  /** Bigger text box (FoodLog's "What did you have?"). */
  large?: boolean;
  label: ComponentChildren;
  value: string;
  onInput: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  type?: 'text' | 'email';
  error?: string;
  autoComplete?: string;
}) {
  const id = useId();
  const eid = useId();
  const common = {
    id,
    value,
    placeholder,
    'aria-invalid': error ? ('true' as const) : undefined,
    'aria-describedby': error ? eid : undefined,
  };
  return (
    <div class={large ? 'text-field text-field--lg' : 'text-field'}>
      <label for={id}>{label}</label>
      {multiline ? (
        <textarea {...common} rows={3} onInput={(e) => onInput(e.currentTarget.value)} />
      ) : (
        <input
          {...common}
          type={type}
          list={undefined}
          autoComplete={autoComplete ?? 'off'}
          inputMode={type === 'email' ? 'email' : 'text'}
          onInput={(e) => onInput(e.currentTarget.value)}
        />
      )}
      {error && <FieldError id={eid}>{error}</FieldError>}
    </div>
  );
}

// ---- Buttons --------------------------------------------------------------------

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { children: ComponentChildren };

export function SaveButton({ children, ...rest }: ButtonProps) {
  return <button type="button" class="btn btn--primary btn--save" {...rest}>{children}</button>;
}

export function PrimaryButton({ children, ...rest }: ButtonProps) {
  return <button type="button" class="btn btn--primary" {...rest}>{children}</button>;
}

export function SecondaryButton({ children, ...rest }: ButtonProps) {
  return <button type="button" class="btn btn--secondary" {...rest}>{children}</button>;
}

export function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="btn btn--danger" onClick={onClick}>
      <Trash color="var(--danger-text)" />
      Delete this entry
    </button>
  );
}

// ---- Banners ------------------------------------------------------------------------

export function EditBanner() {
  return <div class="edit-banner">You're changing an entry you already saved.</div>;
}

/** Orange banner with a title, a line of detail, and an action button. */
export function WarnBanner({
  title, body, actionLabel, actionHref,
}: { title: string; body: string; actionLabel?: string; actionHref?: string }) {
  return (
    <div class="warn-banner" role="status">
      <span class="warn-banner__text">
        <span class="warn-banner__title">{title}</span>
        <span class="warn-banner__body">{body}</span>
      </span>
      {actionLabel && actionHref && (
        <a class="btn btn--primary warn-banner__action" href={actionHref}>{actionLabel}</a>
      )}
    </div>
  );
}

// ---- Mini-log ---------------------------------------------------------------------------

export interface MiniLogRow {
  key: string;
  when: string;
  what: string;
  editHref: string;
  /** Read aloud for the Edit link, e.g. "Edit 9:30 AM blood pressure". */
  editLabel: string;
}

/** "Earlier today" list at the bottom of each entry screen. Hidden when empty. */
export function MiniLog({ title, rows }: { title: string; rows: MiniLogRow[] }) {
  const id = useId();
  if (!rows.length) return null;
  return (
    <section class="card mini-log" aria-labelledby={id}>
      <h2 class="mini-log__title" id={id}>{title}</h2>
      {rows.map((r) => (
        <div class="mini-log__row" key={r.key}>
          <span class="mini-log__text">
            <span class="mini-log__when">{r.when}</span>
            <span class="mini-log__what">{r.what}</span>
          </span>
          <a class="mini-log__edit" href={r.editHref} aria-label={r.editLabel}>Edit</a>
        </div>
      ))}
    </section>
  );
}

// ---- Dialogs ---------------------------------------------------------------------------

/**
 * A pop-up box. Uses the built-in <dialog>, which keeps focus inside and closes
 * with the back gesture or Escape (that calls onClose).
 */
export function Modal({
  open, title, onClose, children,
}: { open: boolean; title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Layout effect, not useEffect: an open modal makes the rest of the page inert, so
  // closing a frame late would swallow a tap or keystroke made right after closing.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      class="dialog"
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      {open && (
        <div class="dialog__body">
          <h2 id={titleId}>{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A question with one or two big buttons. */
export function ConfirmDialog({
  open, title, children, confirmLabel, cancelLabel, onConfirm, onCancel, danger,
}: {
  open: boolean;
  title: string;
  children: ComponentChildren;
  confirmLabel: string;
  /** Leave out for a dialog with only one button. */
  cancelLabel?: string;
  onConfirm: () => void;
  /** Called for the second button, Escape, or the back gesture. */
  onCancel: () => void;
  danger?: boolean;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      {children}
      <button
        type="button"
        class={danger ? 'btn btn--danger btn--confirm' : 'btn btn--primary btn--confirm'}
        onClick={onConfirm}
        autofocus={!cancelLabel}
      >
        {confirmLabel}
      </button>
      {cancelLabel && (
        <button type="button" class="btn btn--outline-dark" onClick={onCancel} autofocus>
          {cancelLabel}
        </button>
      )}
    </Modal>
  );
}

// ---- Toast --------------------------------------------------------------------------------

type ToastListener = (msg: string | null) => void;
const toastListeners = new Set<ToastListener>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Show a short message like "Saved" at the bottom of the screen for a few seconds. */
export function showToast(message: string, ms = 3000): void {
  clearTimeout(toastTimer);
  toastListeners.forEach((fn) => fn(message));
  toastTimer = setTimeout(() => toastListeners.forEach((fn) => fn(null)), ms);
}

/** Put once at the root of the app. The live region is always present so it gets read aloud. */
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    toastListeners.add(setMsg);
    return () => { toastListeners.delete(setMsg); };
  }, []);
  return (
    <div aria-live="polite" role="status">
      {msg && (
        <div class="toast">
          <Check color="#FFFFFF" size={22} />
          {msg}
        </div>
      )}
    </div>
  );
}
