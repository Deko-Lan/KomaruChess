export default function BulletIcon({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      data-testid="bullet-icon"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M14.5 3.5 20.5 9.5 17 16l-4-1-4-4-1-4z" />
      <path d="m13 11 2-2" />
      <path d="m10 14-6.5 6.5" />
      <path d="m5.5 17.5 1 1M3.5 19.5l1 1" />
    </svg>
  )
}
