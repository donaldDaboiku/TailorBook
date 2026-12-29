import { useEffect, useState } from 'react'
import {
  fetchBillingPlan,
  firstError,
  startBillingCheckout,
  type BillingPlan,
} from '../api'
import { useAuth } from '../auth'

export default function SubscriptionBillingCard({
  title = 'Subscription',
  lead,
}: {
  title?: string
  lead?: string
}) {
  const { user } = useAuth()
  const [plan, setPlan] = useState<BillingPlan | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingPlan, setLoadingPlan] = useState(true)

  useEffect(() => {
    let cancelled = false

    fetchBillingPlan()
      .then((next) => {
        if (!cancelled) {
          setPlan(next)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(firstError(err))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPlan(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  async function onPay(period: 'monthly' | 'yearly') {
    setError('')
    setBusy(true)

    try {
      const checkout = await startBillingCheckout(period)
      window.location.assign(checkout.authorization_url)
    } catch (err) {
      setError(firstError(err))
      setBusy(false)
    }
  }

  const access = user?.subscription_access ?? 'free'
  const until = user?.subscribed_until
  const daysLeft = until ? daysUntil(until) : null

  return (
    <section className="card muted-card">
      <h2 className="section-title">{title}</h2>
      {lead && <p className="lede">{lead}</p>}

      {!lead && access === 'free' && (
        <p className="status">Your shop is on the free plan.</p>
      )}
      {access === 'trial' && (
        <p className="status">
          {daysLeft !== null && daysLeft <= 3
            ? `Your free trial ends on ${until}. Subscribe before that day to keep the shop open.`
            : `Your trial runs until ${until}. Subscribe before that day to keep the shop open.`}
        </p>
      )}
      {access === 'subscribed' && (
        <p className="status">
          {daysLeft !== null && daysLeft <= 3
            ? `Your plan ends on ${until}. Renew before that day to keep the shop open.`
            : `Subscribed${until ? ` until ${until}` : ''}.`}
        </p>
      )}
      {access === 'expired' && (
        <p className="status">
          {user?.subscription_status === 'free'
            ? `Your free trial ended${until ? ` on ${until}` : ''}. Subscribe to keep using the shop.`
            : `Your paid plan ended${until ? ` on ${until}` : ''}. Renew to keep using the shop.`}
        </p>
      )}

      {loadingPlan && <p className="status">Loading plan…</p>}

      {plan && (
        <p className="lede">
          {plan.label}: {plan.amount_label} for {plan.days} days (Paystack).
        </p>
      )}
      {plan?.yearly && (
        <p className="lede">
          {plan.yearly.label}: {plan.yearly.amount_label} for{' '}
          {plan.yearly.days} days.
          {plan.yearly.saving_label &&
            ` You save ${plan.yearly.saving_label} compared with paying monthly.`}
        </p>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="primary"
        onClick={() => void onPay('monthly')}
        disabled={busy || loadingPlan || !plan?.enabled}
      >
        {busy
          ? 'Opening Paystack…'
          : access === 'subscribed'
            ? 'Extend 1 month with Paystack'
            : 'Pay monthly with Paystack'}
      </button>
      {plan?.yearly && (
        <button
          type="button"
          className="secondary"
          onClick={() => void onPay('yearly')}
          disabled={busy || loadingPlan || !plan.enabled}
        >
          {access === 'subscribed'
            ? `Extend 1 year (${plan.yearly.amount_label})`
            : `Pay yearly (${plan.yearly.amount_label})`}
        </button>
      )}

      {plan && !plan.enabled && (
        <p className="status">
          Online payments are not set up yet. Ask the admin to configure
          Paystack, or renew manually.
        </p>
      )}
    </section>
  )
}

function daysUntil(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number)
  const target = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  target.setHours(0, 0, 0, 0)

  return Math.round((target.getTime() - today.getTime()) / 86400000)
}
