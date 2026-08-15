/** Public files under `public/`, prefixed with Vite's GitHub Pages base. */
export function assetUrl(path: string) {
  const base = import.meta.env.BASE_URL
  return `${base}${path.replace(/^\//, '')}`
}
