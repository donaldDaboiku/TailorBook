import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  fetchHealth,
  firstError,
  verifyBillingPayment,
  type Customer,
  type CustomerJob,
  type Measurement,
} from './api'
import { AuthProvider, useAuth } from './auth'
import InstallButton from './InstallButton'
import SyncBanner from './SyncBanner'
import AdminShopsPage from './pages/AdminShopsPage'
import CataloguePage from './pages/CataloguePage'
import CustomerDetailPage from './pages/CustomerDetailPage'
import CustomerFormPage from './pages/CustomerFormPage'
import CustomersPage from './pages/CustomersPage'
import ExpenseFormPage from './pages/ExpenseFormPage'
import ExpensesPage from './pages/ExpensesPage'
import HomePage from './pages/HomePage'
import JobFormPage from './pages/JobFormPage'
import JobsPage from './pages/JobsPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import HowToUseTutorial from './pages/HowToUseTutorial'
import LoginPage from './pages/LoginPage'
import MeasurementDetailPage from './pages/MeasurementDetailPage'
import MeasurementFormPage from './pages/MeasurementFormPage'
import MorePage from './pages/MorePage'
import PaymentFormPage from './pages/PaymentFormPage'
import PickCustomerPage from './pages/PickCustomerPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SmartCapturePage from './pages/SmartCapturePage'
import SubscriptionBillingCard from './pages/SubscriptionBillingCard'
import WhatsAppComposePage from './pages/WhatsAppComposePage'
import { useI18n } from './i18n'
import { hasSeenTutorial, markTutorialSeen } from './tutorial'

type Gate = 'loading' | 'ready'
type Tab = 'home' | 'customers' | 'jobs' | 'finance' | 'more'
type Screen =
  | { name: 'home' }
  | { name: 'jobs' }
  | { name: 'pick-customer'; purpose: 'job' | 'payment' }
  | { name: 'customers' }
  | { name: 'customer-create' }
  | { name: 'capture' }
  | { name: 'customer-detail'; id: string }
  | { name: 'customer-edit'; customer: Customer }
  | { name: 'measurement-create'; customer: Customer; seed?: Measurement | null }
  | { name: 'measurement-detail'; customer: Customer; measurementId: string }
  | { name: 'job-create'; customer: Customer }
  | { name: 'job-edit'; customer: Customer; job: CustomerJob }
  | { name: 'payment-create'; customer: Customer; jobId?: string }
  | { name: 'whatsapp'; customer: Customer }
  | { name: 'expenses' }
  | { name: 'expense-create' }
  | { name: 'catalogue' }
  | { name: 'more' }

export default function App() {
  const { t } = useI18n()
  const [gate, setGate] = useState<Gate>('loading')
  const [appName, setAppName] = useState('Shop')

  useEffect(() => {
    let cancelled = false

    async function connect() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setGate('ready')
        return
      }

      try {
        const health = await fetchHealth()
        if (cancelled) {
          return
        }

        setAppName(health.app)
        document.title = health.app
      } catch {
        // The shop can still open from what is already saved on the phone.
      }

      if (!cancelled) {
        setGate('ready')
      }
    }

    void connect()

    return () => {
      cancelled = true
    }
  }, [])

  if (gate === 'loading') {
    return (
      <Shell appName={appName}>
        <section className="card">
          <h1>{t('gate.waking')}</h1>
          <p className="lede">{t('gate.wakingNote')}</p>
        </section>
      </Shell>
    )
  }

  return (
    <AuthProvider appName={appName} offline={false}>
      <AuthenticatedApp />
    </AuthProvider>
  )
}

function AuthenticatedApp() {
  const { user, loading, appName, setUser, logout } = useAuth()
  const [authScreen, setAuthScreen] = useState<
    'login' | 'register' | 'forgot' | 'reset'
  >(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('reset') === '1') {
      return 'reset'
    }

    return params.get('invite') ? 'register' : 'login'
  })
  const [resetEmail, setResetEmail] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('email') ?? ''
  })
  const [resetToken, setResetToken] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('token') ?? ''
  })
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [billingMessage, setBillingMessage] = useState('')
  const [billingError, setBillingError] = useState('')
  const [billingBusy, setBillingBusy] = useState(false)
  const [showTutorial, setShowTutorial] = useState(false)
  const wasSignedIn = useRef(false)

  useEffect(() => {
    if (user) {
      wasSignedIn.current = true
      return
    }

    if (!wasSignedIn.current) {
      return
    }

    wasSignedIn.current = false
    const params = new URLSearchParams(window.location.search)
    if (params.get('reset') !== '1') {
      setAuthScreen('login')
    }
  }, [user])

  useEffect(() => {
    if (!user || (user.role === 'admin' && !user.is_demo_account)) {
      setShowTutorial(false)
      return
    }

    setShowTutorial(!hasSeenTutorial(user.id))
  }, [user?.id, user?.role])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('reset') !== '1') {
      return
    }

    setResetEmail(params.get('email') ?? '')
    setResetToken(params.get('token') ?? '')
    setAuthScreen('reset')
    window.history.replaceState({}, '', window.location.pathname)
  }, [])

  useEffect(() => {
    if (
      !user
      || user.role === 'admin'
      || user.is_demo_account
    ) {
      return
    }

    const params = new URLSearchParams(window.location.search)
    if (params.get('billing') !== '1') {
      return
    }

    const reference = params.get('reference') || params.get('trxref')
    const cataloguePack = params.get('kind') === 'catalogue'
    window.history.replaceState({}, '', window.location.pathname)

    if (!reference) {
      return
    }

    let cancelled = false
    setBillingBusy(true)
    setBillingError('')
    setBillingMessage('Confirming Paystack payment…')

    verifyBillingPayment(reference)
      .then((next) => {
        if (cancelled) {
          return
        }
        setUser(next)
        setBillingMessage(
          cataloguePack
            ? '10 more styles are ready.'
            : `Welcome. Your shop is subscribed until ${next.subscribed_until}.`,
        )
        setScreen(cataloguePack ? { name: 'catalogue' } : { name: 'more' })
      })
      .catch((err) => {
        if (!cancelled) {
          setBillingError(firstError(err))
          setBillingMessage('')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBillingBusy(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [user?.id, user?.role, user?.is_demo_account, setUser])

  if (loading) {
    return (
      <Shell appName={appName}>
        <p className="status">Loading your shop…</p>
      </Shell>
    )
  }

  if (!user) {
    return (
      <Shell appName={appName} signedOut>
        {authScreen === 'register' ? (
          <RegisterPage onShowLogin={() => setAuthScreen('login')} />
        ) : authScreen === 'forgot' ? (
          <ForgotPasswordPage onShowLogin={() => setAuthScreen('login')} />
        ) : authScreen === 'reset' && resetEmail && resetToken ? (
          <ResetPasswordPage
            email={resetEmail}
            token={resetToken}
            onDone={() => setAuthScreen('login')}
          />
        ) : (
          <LoginPage
            onShowRegister={() => setAuthScreen('register')}
            onShowForgot={() => setAuthScreen('forgot')}
          />
        )}
      </Shell>
    )
  }

  if (user.role === 'admin' && !user.is_demo_account) {
    return (
      <Shell appName={appName} signedOut wide>
        <AdminShopsPage />
      </Shell>
    )
  }

  if (showTutorial) {
    return (
      <Shell appName={appName} signedOut demoMode={user.is_demo_account}>
        <HowToUseTutorial
          onDone={() => {
            markTutorialSeen(user.id)
            setShowTutorial(false)
          }}
        />
      </Shell>
    )
  }

  if (user.subscription_access === 'expired') {
    return (
      <Shell appName={appName} signedOut demoMode={user.is_demo_account}>
        <section className="card">
          <h1>
            {user.subscription_status === 'free'
              ? 'Trial ended'
              : 'Subscription expired'}
          </h1>
          <p className="lede">
            {user.subscription_status === 'free'
              ? 'Your 7-day trial has ended. Subscribe to open customers, jobs, and expenses again.'
              : 'Renew your shop plan to open customers, jobs, and expenses again.'}
          </p>
          {billingBusy && <p className="status">{billingMessage}</p>}
          {billingMessage && !billingBusy && (
            <p className="status">{billingMessage}</p>
          )}
          {billingError && (
            <p className="form-error" role="alert">
              {billingError}
            </p>
          )}
        </section>
        <SubscriptionBillingCard title="Renew plan" />
        <section className="card muted-card">
          <button type="button" className="secondary" onClick={() => logout()}>
            Sign out
          </button>
        </section>
      </Shell>
    )
  }

  const tab: Tab =
    screen.name === 'home' || screen.name === 'pick-customer'
      ? 'home'
      : screen.name === 'jobs'
        ? 'jobs'
        : screen.name === 'expenses' || screen.name === 'expense-create'
          ? 'finance'
          : screen.name === 'more' || screen.name === 'catalogue'
            ? 'more'
            : 'customers'

  return (
    <Shell
      appName={appName}
      demoMode={user.is_demo_account}
      tab={tab}
      onTabChange={(next) => {
        if (next === 'home') {
          setScreen({ name: 'home' })
        } else if (next === 'jobs') {
          setScreen({ name: 'jobs' })
        } else if (next === 'finance') {
          setScreen({ name: 'expenses' })
        } else if (next === 'more') {
          setScreen({ name: 'more' })
        } else {
          setScreen({ name: 'customers' })
        }
      }}
    >
      {(billingBusy || billingMessage || billingError) && (
        <section className="card muted-card">
          {billingBusy && <p className="status">{billingMessage}</p>}
          {billingMessage && !billingBusy && (
            <p className="status">{billingMessage}</p>
          )}
          {billingError && (
            <p className="form-error" role="alert">
              {billingError}
            </p>
          )}
        </section>
      )}

      {screen.name === 'home' && (
        <HomePage
          onAddCustomer={() => setScreen({ name: 'customer-create' })}
          onAddJob={() => setScreen({ name: 'pick-customer', purpose: 'job' })}
          onAddPayment={() =>
            setScreen({ name: 'pick-customer', purpose: 'payment' })
          }
          onAddExpense={() => setScreen({ name: 'expense-create' })}
          onOpenJobs={() => setScreen({ name: 'jobs' })}
          onOpenJob={(job) =>
            setScreen({ name: 'customer-detail', id: job.customer_id })
          }
          onOpenMore={() => setScreen({ name: 'more' })}
        />
      )}

      {screen.name === 'jobs' && (
        <JobsPage
          onBack={() => setScreen({ name: 'home' })}
          onOpen={(job) =>
            setScreen({ name: 'customer-detail', id: job.customer_id })
          }
        />
      )}

      {screen.name === 'pick-customer' && (
        <PickCustomerPage
          purpose={screen.purpose}
          onCancel={() => setScreen({ name: 'home' })}
          onCreate={() => setScreen({ name: 'customer-create' })}
          onPick={(customer) =>
            setScreen(
              screen.purpose === 'job'
                ? { name: 'job-create', customer }
                : { name: 'payment-create', customer },
            )
          }
        />
      )}

      {screen.name === 'customers' && (
        <CustomersPage
          onOpen={(id) => setScreen({ name: 'customer-detail', id })}
          onCreate={() => setScreen({ name: 'customer-create' })}
          onCapture={
            user.is_demo_account
              ? undefined
              : () => setScreen({ name: 'capture' })
          }
          readOnly={user.is_demo_account}
        />
      )}

      {screen.name === 'customer-create' && (
        <CustomerFormPage
          onCancel={() => setScreen({ name: 'customers' })}
          onSaved={(customer) =>
            setScreen({ name: 'customer-detail', id: customer.id })
          }
        />
      )}

      {screen.name === 'capture' && (
        <SmartCapturePage
          onCancel={() => setScreen({ name: 'customers' })}
          onSaved={(customer) =>
            setScreen({ name: 'customer-detail', id: customer.id })
          }
        />
      )}

      {screen.name === 'customer-detail' && (
        <CustomerDetailPage
          id={screen.id}
          onBack={() => setScreen({ name: 'customers' })}
          onEdit={(customer) => setScreen({ name: 'customer-edit', customer })}
          onArchived={() => setScreen({ name: 'customers' })}
          onTakeMeasurements={(customer) =>
            setScreen({ name: 'measurement-create', customer })
          }
          onOpenMeasurement={(customer, measurementId) =>
            setScreen({ name: 'measurement-detail', customer, measurementId })
          }
          onDuplicateMeasurement={(customer, measurement) =>
            setScreen({
              name: 'measurement-create',
              customer,
              seed: measurement,
            })
          }
          onAddJob={(customer) => setScreen({ name: 'job-create', customer })}
          onEditJob={(customer, job) =>
            setScreen({ name: 'job-edit', customer, job })
          }
          onAddPayment={(customer, jobId) =>
            setScreen({ name: 'payment-create', customer, jobId })
          }
          onWhatsApp={(customer) => setScreen({ name: 'whatsapp', customer })}
        />
      )}

      {screen.name === 'whatsapp' && (
        user.is_demo_account ? (
          <section className="card">
            <p className="status">WhatsApp messaging is disabled in demo accounts.</p>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                setScreen({ name: 'customer-detail', id: screen.customer.id })
              }
            >
              Back
            </button>
          </section>
        ) : (
          <WhatsAppComposePage
            customer={screen.customer}
            onBack={() =>
              setScreen({ name: 'customer-detail', id: screen.customer.id })
            }
          />
        )
      )}

      {screen.name === 'customer-edit' && (
        <CustomerFormPage
          customer={screen.customer}
          onCancel={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
          onSaved={(customer) =>
            setScreen({ name: 'customer-detail', id: customer.id })
          }
        />
      )}

      {screen.name === 'measurement-create' && (
        <MeasurementFormPage
          customer={screen.customer}
          seed={screen.seed}
          onCancel={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
          onSaved={(measurement) =>
            setScreen({
              name: 'measurement-detail',
              customer: screen.customer,
              measurementId: measurement.id,
            })
          }
        />
      )}

      {screen.name === 'measurement-detail' && (
        <MeasurementDetailPage
          customer={screen.customer}
          measurementId={screen.measurementId}
          onBack={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
          onDuplicate={(measurement) =>
            setScreen({
              name: 'measurement-create',
              customer: screen.customer,
              seed: measurement,
            })
          }
        />
      )}

      {(screen.name === 'job-create' || screen.name === 'job-edit') && (
        <JobFormPage
          customer={screen.customer}
          job={screen.name === 'job-edit' ? screen.job : undefined}
          onCancel={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
          onSaved={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
        />
      )}

      {screen.name === 'payment-create' && (
        <PaymentFormPage
          customer={screen.customer}
          preferredJobId={screen.jobId}
          onCancel={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
          onSaved={() =>
            setScreen({ name: 'customer-detail', id: screen.customer.id })
          }
        />
      )}

      {screen.name === 'expenses' && (
        <ExpensesPage
          onCreate={() => setScreen({ name: 'expense-create' })}
          readOnly={user.is_demo_account}
        />
      )}

      {screen.name === 'expense-create' && (
        <ExpenseFormPage
          onCancel={() => setScreen({ name: 'expenses' })}
          onSaved={() => setScreen({ name: 'expenses' })}
        />
      )}

      {screen.name === 'catalogue' && (
        <CataloguePage onBack={() => setScreen({ name: 'more' })} />
      )}

      {screen.name === 'more' && (
        <MorePage
          onShowTutorial={() => setShowTutorial(true)}
          onOpenCatalogue={() => setScreen({ name: 'catalogue' })}
        />
      )}
    </Shell>
  )
}

function Shell({
  appName,
  children,
  signedOut = false,
  hideHeader = false,
  wide = false,
  demoMode = false,
  tab = 'home',
  onTabChange,
}: {
  appName: string
  children: ReactNode
  signedOut?: boolean
  hideHeader?: boolean
  wide?: boolean
  demoMode?: boolean
  tab?: Tab
  onTabChange?: (tab: Tab) => void
}) {
  const { t } = useI18n()
  const shellClass = ['app', signedOut ? 'signed-out' : '', wide ? 'admin-web' : '']
    .filter(Boolean)
    .join(' ')

  return (
    <div className={shellClass}>
      {!hideHeader && (
        <header className="topbar">
          <p className="app-name">
            <img className="app-mark" src="/icons/icon-192.png" alt="" />
            {appName || 'Shop'}
          </p>
          <InstallButton />
        </header>
      )}

      {demoMode && (
        <aside className="demo-banner" role="status">
          <strong>DEMO ACCOUNT</strong>
          <span>
            Read-only sample data. Changes, purchases, and WhatsApp messages
            are disabled.
          </span>
        </aside>
      )}

      {!signedOut && !demoMode && <SyncBanner />}
      <main>{children}</main>

      {!signedOut && (
        <div className="tab-dock">
          <nav className="tabbar" aria-label="Main">
          <TabButton
            label={t('nav.home')}
            current={tab === 'home'}
            onClick={() => onTabChange?.('home')}
            icon="home"
          />
          <TabButton
            label={t('nav.clients')}
            current={tab === 'customers'}
            onClick={() => onTabChange?.('customers')}
            icon="clients"
          />
          <TabButton
            label={t('nav.jobs')}
            current={tab === 'jobs'}
            onClick={() => onTabChange?.('jobs')}
            icon="jobs"
          />
          <TabButton
            label={t('nav.finance')}
            current={tab === 'finance'}
            onClick={() => onTabChange?.('finance')}
            icon="finance"
          />
          <TabButton
            label={t('nav.more')}
            current={tab === 'more'}
            onClick={() => onTabChange?.('more')}
            icon="more"
          />
        </nav>
        </div>
      )}
    </div>
  )
}

function TabButton({
  label,
  current,
  onClick,
  icon,
}: {
  label: string
  current: boolean
  onClick: () => void
  icon: 'home' | 'clients' | 'jobs' | 'finance' | 'more'
}) {
  return (
    <button
      type="button"
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
    >
      <TabIcon name={icon} />
      {label}
    </button>
  )
}

function TabIcon({
  name,
}: {
  name: 'home' | 'clients' | 'jobs' | 'finance' | 'more'
}) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }

  if (name === 'home') {
    return (
      <svg {...common}>
        <path d="M4 11.5 12 4l8 7.5" />
        <path d="M7 10.5V20h10v-9.5" />
      </svg>
    )
  }
  if (name === 'clients') {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="2.5" />
        <circle cx="16" cy="9" r="2" />
        <path d="M4.5 18c.8-2.4 2.4-3.5 4.5-3.5s3.7 1.1 4.5 3.5" />
        <path d="M14 14.6c1.3-.4 2.5-.2 3.6.7 1 1 1.6 2 1.9 2.7" />
      </svg>
    )
  }
  if (name === 'jobs') {
    return (
      <svg {...common}>
        <path d="M8 7V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1" />
        <path d="M4 7h16v12H4z" />
      </svg>
    )
  }
  if (name === 'finance') {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M3 10h18" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M6 7h12M6 12h12M6 17h12" />
    </svg>
  )
}
