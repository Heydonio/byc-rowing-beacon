/** Set only when the site is hosted in a sub-folder (GitHub Pages). Empty on Vercel. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const withBase = (path: string) => `${BASE_PATH}${path}`;
