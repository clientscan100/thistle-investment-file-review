'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateSso } from '@/app/actions/firm'

type SsoState = { enabled: boolean; domain: string; tenantId: string }

export function SsoSettingsForm({ initial, canEdit }: { initial: SsoState; canEdit: boolean }) {
  const router = useRouter()
  const [state, setState] = useState<SsoState>(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const dirty = state.enabled !== initial.enabled || state.domain !== initial.domain || state.tenantId !== initial.tenantId

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        startTransition(async () => {
          const result = await updateSso(state)
          if (!result.ok) return setError(result.error)
          toast.success('Microsoft sign-in settings saved')
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Microsoft sign-in"
        description={
          canEdit
            ? 'Let colleagues sign in with their Microsoft 365 work account. Your IT administrator gives consent once, then anyone with an email on your domain from your Microsoft tenant can sign in and is added as a member.'
            : 'Only the company owner can change Microsoft sign-in settings.'
        }
        footer={
          canEdit ? (
            <Button type="submit" disabled={pending || !dirty}>
              {pending ? <Spinner /> : null}
              Save
            </Button>
          ) : undefined
        }
      >
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="sso-enabled" className="flex flex-col items-start gap-0.5">
            <span>Allow Microsoft sign-in</span>
            <span className="text-xs font-normal text-muted-foreground">Sign-ins from any other tenant are rejected.</span>
          </Label>
          <Switch
            id="sso-enabled"
            checked={state.enabled}
            disabled={!canEdit}
            onCheckedChange={(enabled) => setState((s) => ({ ...s, enabled }))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sso-domain">Email domain</Label>
          <Input
            id="sso-domain"
            placeholder="yourcompany.co.uk"
            value={state.domain}
            disabled={!canEdit}
            onChange={(e) => setState((s) => ({ ...s, domain: e.target.value.trim().toLowerCase() }))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sso-tenant">Microsoft Entra tenant ID</Label>
          <Input
            id="sso-tenant"
            placeholder="00000000-0000-0000-0000-000000000000"
            className="font-mono"
            value={state.tenantId}
            disabled={!canEdit}
            onChange={(e) => setState((s) => ({ ...s, tenantId: e.target.value.trim().toLowerCase() }))}
          />
          <p className="text-xs text-muted-foreground">Found in the Microsoft Entra admin centre, under Overview.</p>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </SettingsCard>
    </form>
  )
}
