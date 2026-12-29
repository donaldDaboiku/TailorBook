import { useEffect, useState } from 'react'
import { fetchBillingPlan, fetchHome, fetchWhatsAppTemplates, firstError, type BillingPlan, type HomeDashboard, type ShopJob, type User, type WhatsAppTemplateKey } from '../api'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'

function timeGreeting(t: (key: string) => string, now = new Date()): string {
  const hour = now.getHours()
  if (hour < 12) {
    return t('home.morning')
  }
  if (hour < 17) {
    return t('home.afternoon')
  }
  return t('home.evening')
}

function planNotice(user: User | null): string {
  const until = user?.subscribed_until
  const access = user?.subscription_access

  if (!until || (access !== 'trial' && access !== 'subscribed')) {
    return ''
  }

  const [year, month, day] = until.split('-').map(Number)
  const target = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  target.setHours(0, 0, 0, 0)
  const days = Math.round((target.getTime() - today.getTime()) / 86400000)

  if (days < 0 || days > 3) {
    return ''
  }

  if (access === 'trial') {
    return `Your free trial ends on ${until}. Subscribe before that day to keep the shop open.`
  }

  return `Your plan ends on ${until}. Renew before that day to keep the shop open.`
}

export default function HomePage({
  onAddCustomer,
  onAddJob,
  onAddPayment,
  onAddExpense,
  onOpenJobs,
  onOpenJob,
  onOpenMore,
}: {
  onAddCustomer: () => void
  onAddJob: () => void
  onAddPayment: () => void
  onAddExpense: () => void
  onOpenJobs: () => void
  onOpenJob: (job: ShopJob) => void
  onOpenMore: () => void
}) {
  const { user, appName } = useAuth()
  const { t } = useI18n()
  const [home, setHome] = useState<HomeDashboard | null>(null)
  const [plan, setPlan] = useState<BillingPlan | null>(null)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState('')
  const initial = (user?.name ?? 'S').trim().charAt(0).toUpperCase()

  useEffect(() => {
    let cancelled = false

    fetchHome()
      .then((next) => {
        if (!cancelled) {
          setHome(next)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(firstError(err))
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (user?.subscription_access !== 'trial') {
      return
    }

    let cancelled = false

    fetchBillingPlan()
      .then((next) => {
        if (!cancelled) {
          setPlan(next)
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [user?.subscription_access])

  async function openMessage(job: ShopJob, key: WhatsAppTemplateKey) {
    if (demoMode) {
      return
    }

    setError('')
    setOpening(`${job.id}:${key}`)

    try {
      const bundle = await fetchWhatsAppTemplates(job.customer_id)
      const template = bundle.templates.find((row) => row.key === key)

      if (!bundle.whatsapp_number || !template?.url) {
        setError(t('home.noPhone'))
        return
      }

      window.location.assign(template.url)
    } catch (err) {
      setError(firstError(err))
    } finally {
      setOpening('')
    }
  }

  const dueToday = home?.due_today ?? []
  const notice = planNotice(user)
  const demoMode = user?.is_demo_account ?? false

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <p className="app-name">{appName || 'TailorMate'}</p>
          <h1>{timeGreeting(t)}!</h1>
          <p className="status">{t('home.organize')}</p>
        </div>
        <div className="dash-tools">
          <button
            type="button"
            className="avatar"
            onClick={onOpenMore}
            aria-label="Account"
          >
            {initial}
          </button>
        </div>
      </header>

      {notice && <p className="status">{notice}</p>}

      {user?.subscription_access === 'trial' && plan && (
        <p className="status">
          After your free trial: {plan.amount_label} for {plan.days} days.
          {plan.yearly
            ? ` Or ${plan.yearly.amount_label} for ${plan.yearly.days} days.`
            : ''}
        </p>
      )}

      <section className="balance-card">
        <p className="balance-label">{t('home.outstanding')}</p>
        <p className="balance-amount">
          {home?.outstanding_label ?? '—'}
        </p>
        <p className="balance-note">{t('home.owed')}</p>
        <p className="balance-note">
          {t('home.received')}: {home?.received_week_label ?? '—'}
        </p>
        <MoneySplit outstanding={home?.outstanding} received={home?.received_week} />
        <div className="balance-stats">
          <button type="button" onClick={onOpenJobs}>
            <strong>{home?.active_jobs ?? '—'}</strong>
            <span>{t('home.active')}</span>
          </button>
          <button type="button" onClick={onOpenJobs}>
            <strong>{home?.due_soon ?? '—'}</strong>
            <span>{t('home.due')}</span>
          </button>
        </div>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {!demoMode && <div className="dash-grid">
        <button type="button" className="dash-tile accent" onClick={onAddCustomer}>
          <TileIcon name="person" />
          <span className="dash-tile-title">{t('home.newCustomer')}</span>
          <span className="dash-tile-note">{t('home.newCustomerNote')}</span>
        </button>
        <button type="button" className="dash-tile" onClick={onAddJob}>
          <TileIcon name="job" />
          <span className="dash-tile-title">{t('home.newJob')}</span>
          <span className="dash-tile-note">{t('home.newJobNote')}</span>
        </button>
        <button type="button" className="dash-tile" onClick={onAddPayment}>
          <TileIcon name="pay" />
          <span className="dash-tile-title">{t('home.payment')}</span>
          <span className="dash-tile-note">{t('home.paymentNote')}</span>
        </button>
        <button type="button" className="dash-tile" onClick={onAddExpense}>
          <TileIcon name="expense" />
          <span className="dash-tile-title">{t('home.expense')}</span>
          <span className="dash-tile-note">{t('home.expenseNote')}</span>
        </button>
      </div>}

      <section className="card dash-upcoming">
        <h2 className="section-title">{t('home.dueToday')}</h2>
        <p className="status">{t('home.dueTodayNote')}</p>
        {opening && <p className="status">{t('home.opening')}</p>}
        {home && dueToday.length === 0 ? (
          <p className="status">{t('home.dueNone')}</p>
        ) : null}
        {dueToday.length > 0 ? (
          <ul className="admin-list">
            {dueToday.map((job) => (
              <li key={job.id} className="due-row">
                <div className="admin-list-main">
                  <strong>{job.customer_name ?? t('home.customer')}</strong>
                  <span className="status">
                    {job.title} · {job.outstanding_label}
                  </span>
                </div>
                {!demoMode && <div className="due-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={opening !== ''}
                    onClick={() => openMessage(job, 'balance_reminder')}
                  >
                    {t('home.balance')}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={opening !== ''}
                    onClick={() => openMessage(job, 'outfit_ready')}
                  >
                    {t('home.ready')}
                  </button>
                </div>}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="card dash-upcoming">
        <div className="row-between">
          <h2 className="section-title">{t('home.upcoming')}</h2>
          <button type="button" className="link" onClick={onOpenJobs}>
            {t('home.viewAll')}
          </button>
        </div>
        <button type="button" className="week-chip" onClick={onOpenJobs}>
          <span>
            <strong>{t('home.week')}</strong>
            <span className="status">{t('home.weekNote')}</span>
          </span>
          <span aria-hidden="true">›</span>
        </button>
        {(home?.upcoming_jobs.length ?? 0) === 0 ? (
          <p className="status">{t('home.none')}</p>
        ) : (
          <ul className="admin-list">
            {home?.upcoming_jobs.map((job) => (
              <li key={job.id}>
                <button
                  type="button"
                  className="admin-list-row"
                  onClick={() => onOpenJob(job)}
                >
                  <span className="admin-list-main">
                    <strong>{job.title}</strong>
                    <span className="status">
                      {job.customer_name ?? t('home.customer')} · {job.service_date}
                    </span>
                  </span>
                  <span className="status">{job.outstanding_label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function MoneySplit({
  outstanding,
  received,
}: {
  outstanding?: string
  received?: string
}) {
  const owed = Number(outstanding)
  const got = Number(received)

  if (!Number.isFinite(owed) || !Number.isFinite(got) || owed + got <= 0) {
    return null
  }

  const gotShare = Math.round((got / (owed + got)) * 100)
  const owedShare = 100 - gotShare

  return (
    <div
      className="money-bar"
      role="img"
      aria-label={`Received this week ${gotShare} percent. Still outstanding ${owedShare} percent.`}
    >
      <span style={{ width: `${gotShare}%` }} />
      <span style={{ width: `${owedShare}%` }} />
    </div>
  )
}

function TileIcon({ name }: { name: 'person' | 'job' | 'pay' | 'expense' }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }

  if (name === 'person') {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="3" />
        <path d="M5 19c1.5-3 3.8-4.5 7-4.5S17.5 16 19 19" />
      </svg>
    )
  }

  if (name === 'job') {
    return (
      <svg {...common}>
        <path d="M8 7V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1" />
        <path d="M4 7h16v12H4z" />
        <path d="M4 12h16" />
      </svg>
    )
  }

  if (name === 'pay') {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M3 10h18" />
      </svg>
    )
  }

  return (
    <svg {...common}>
      <path d="M6 3h9l3 3v15H6z" />
      <path d="M15 3v4h4" />
      <path d="M8 13h8M8 17h5" />
    </svg>
  )
}
