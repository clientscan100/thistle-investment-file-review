import { Check, Circle } from 'lucide-react'
import { evaluatePassword, type PasswordContext } from '@/lib/auth/password-policy'

export function PasswordRules({ password, context }: { password: string; context?: PasswordContext }) {
  const rules = evaluatePassword(password, context)
  return (
    <ul className="grid gap-1 text-sm sm:grid-cols-2" aria-label="Password requirements">
      {rules.map((rule) => (
        <li key={rule.id} className={rule.met ? 'flex items-center gap-2 text-foreground' : 'flex items-center gap-2 text-muted-foreground'}>
          {rule.met ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : <Circle className="size-4 shrink-0" aria-hidden="true" />}
          <span>
            {rule.label}
            <span className="sr-only">{rule.met ? ' (met)' : ' (not met yet)'}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
