export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#12372f" />
      <path
        d="M22.8 8.5L13.5 21.2H20L17.4 31.5L26.8 18.8H20.3L22.8 8.5Z"
        fill="#4ade80"
      />
      <circle cx="29.5" cy="11.5" r="2.5" fill="#a7f3d0" />
    </svg>
  )
}
