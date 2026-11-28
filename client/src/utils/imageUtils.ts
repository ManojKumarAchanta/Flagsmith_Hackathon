export const safeImageUrl = (url: string | null): string | null =>
  url && url.trim() ? url : null
