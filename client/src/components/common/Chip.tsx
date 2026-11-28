export function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected}
      className={`rounded-full border px-4 py-2 text-sm transition focus:outline-none focus:ring-2 focus:ring-primary ${selected ? 'border-primary bg-primary text-text' : 'border-muted/40 bg-elevated text-text hover:border-text'}`}>
      {label}
    </button>
  )
}
