import { SettingsCard } from '@/components/settings/settings-card'

export function SignInDetailsCard({ methods, lastSignIn, created }: { methods: string[]; lastSignIn: string; created: string }) {
  const rows = [
    { label: 'Sign-in method', value: methods.join(', ') || 'Unknown' },
    { label: 'Last signed in', value: lastSignIn },
    { label: 'Account created', value: created },
  ]
  return (
    <SettingsCard title="Sign-in details">
      <dl className="flex flex-col gap-3 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-medium text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">If you do not recognise a recent sign-in, change your password and sign out everywhere.</p>
    </SettingsCard>
  )
}
