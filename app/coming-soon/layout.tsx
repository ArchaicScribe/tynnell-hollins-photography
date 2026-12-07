import { tangerine } from '@/app/fonts/fonts'
import '../(site)/globals.css'
import '../(site)/styles/tokens.css'

export default function ComingSoonLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={tangerine.variable}>
      <body>{children}</body>
    </html>
  )
}
