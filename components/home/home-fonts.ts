import { Atkinson_Hyperlegible_Next, Caveat } from 'next/font/google'

// Loaded here, not in the root layout, so only the home page downloads them.
export const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ['latin'],
  variable: '--font-home-sans',
  display: 'swap',
  fallback: ['Atkinson Hyperlegible', 'Verdana', 'sans-serif'],
})

export const caveat = Caveat({
  subsets: ['latin'],
  weight: '500',
  variable: '--font-home-hand',
  display: 'swap',
  fallback: ['cursive'],
})
