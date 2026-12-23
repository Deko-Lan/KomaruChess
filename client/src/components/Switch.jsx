// Capsule toggle: the knob always stays inside the track (overflow hidden, knob offset 2px each side).
export default function Switch({ checked, onChange, label, testId, disabled = false, className = '' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center overflow-hidden rounded-full transition-colors duration-200 disabled:opacity-50 ${checked ? 'bg-green-500' : 'bg-komaru-border'} ${className}`}
    >
      <span className={`pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  )
}
