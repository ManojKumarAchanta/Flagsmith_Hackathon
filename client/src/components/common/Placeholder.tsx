export function Placeholder({ title, className = '' }: { title: string; className?: string }) {
  return (
    <div className={`flex h-full min-h-60 items-end rounded-md bg-surface p-3 ${className}`}>
      <span className="line-clamp-3 text-center text-sm font-semibold text-text">{title}</span>
    </div>
  )
}
