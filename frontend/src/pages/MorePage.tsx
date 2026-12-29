import { useEffect, useState, type FormEvent } from 'react'
import {
  deleteAccount,
  downloadShopRecords,
  fetchPresence,
  fetchReferral,
  fetchShopLogo,
  firstError,
  updateBusiness,
  updateProfile,
  uploadShopLogo,
} from '../api'
import { useAuth } from '../auth'
import InstallButton from '../InstallButton'
import { LanguageSelect, useI18n } from '../i18n'
import CommunityPanel from './CommunityPanel'
import ShopReviewCard from './ShopReviewCard'
import MeasurementFieldsSettings from './MeasurementFieldsSettings'
import SubscriptionBillingCard from './SubscriptionBillingCard'

type MoreSection =
  | 'language'
  | 'about'
  | 'tutorial'
  | 'invite'
  | 'review'
  | 'shops'
  | 'contact'
  | 'shop'
  | 'catalogue'
  | 'fields'
  | 'plan'
  | 'account'
  | 'install'
  | 'terms'
  | 'records'
  | 'delete'
  | 'signout'

function inviteMessage(code: string, link: string): string {
  return `Hello! I use TailorMate to manage my tailoring business. Join me and simplify your measurements, customer records, jobs and finances.

Register here: ${link}

Use my invitation code: ${code}`
}

export default function MorePage({
  onShowTutorial,
  onOpenCatalogue,
}: {
  onShowTutorial: () => void
  onOpenCatalogue: () => void
}) {
  const { user, setUser, clearUser, logout, appName } = useAuth()
  const { t } = useI18n()
  const business = user?.business

  const [referralCode, setReferralCode] = useState('')
  const [referralLink, setReferralLink] = useState('')
  const [referralSignedUp, setReferralSignedUp] = useState(0)
  const [referralPaid, setReferralPaid] = useState(0)
  const [threshold, setThreshold] = useState(5)
  const [successful, setSuccessful] = useState(0)
  const [progress, setProgress] = useState(0)
  const [monthsPending, setMonthsPending] = useState(0)
  const [monthsApproved, setMonthsApproved] = useState(0)
  const [referralHistory, setReferralHistory] = useState<
    { id: string; shop_name: string | null; status_label: string; registered_at: string | null; paid_at: string | null }[]
  >([])
  const [referralCopied, setReferralCopied] = useState<'code' | 'link' | ''>('')
  const [referralError, setReferralError] = useState('')
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [marketing, setMarketing] = useState(user?.marketing_consent ?? false)
  const [shopName, setShopName] = useState(business?.name ?? '')
  const [phone, setPhone] = useState(business?.phone ?? '')
  const [whatsappPhone, setWhatsappPhone] = useState(
    business?.whatsapp_phone && business.whatsapp_phone !== business.phone
      ? business.whatsapp_phone
      : '',
  )
  const [unit, setUnit] = useState<'cm' | 'in'>(
    business?.measurement_unit ?? 'in',
  )
  const [currency, setCurrency] = useState(business?.currency ?? 'NGN')
  const [receiptHeader, setReceiptHeader] = useState(
    business?.receipt_header ?? '',
  )
  const [receiptFooter, setReceiptFooter] = useState(
    business?.receipt_footer ?? '',
  )
  const [signatureName, setSignatureName] = useState(
    business?.signature_name ?? '',
  )
  const [stateName, setStateName] = useState(business?.state ?? '')
  const [address, setAddress] = useState(business?.address ?? '')
  const [stateOptions, setStateOptions] = useState<string[]>([])
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoError, setLogoError] = useState('')
  const [accountError, setAccountError] = useState('')
  const [shopError, setShopError] = useState('')
  const [accountSaved, setAccountSaved] = useState(false)
  const [shopSaved, setShopSaved] = useState(false)
  const [accountBusy, setAccountBusy] = useState(false)
  const [shopBusy, setShopBusy] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [section, setSection] = useState<MoreSection>('language')

  const menu: { id: MoreSection; label: string; name: string }[][] = [
    [
      { id: 'language', label: t('language'), name: t('language') },
      { id: 'about', label: 'About', name: 'About the app' },
      { id: 'tutorial', label: 'Guide', name: 'How to use' },
      { id: 'install', label: 'Install', name: 'Install app' },
    ],
    [
      { id: 'shop', label: 'Shop', name: 'Shop settings' },
      { id: 'catalogue', label: 'Designs', name: 'Design catalogue' },
      { id: 'fields', label: 'Fields', name: 'Measurement fields' },
      { id: 'plan', label: 'Plan', name: 'Subscription' },
    ],
    [
      { id: 'invite', label: 'Invite', name: 'Invite a shop' },
      { id: 'review', label: 'Review', name: 'Review TailorMate' },
      { id: 'shops', label: 'Shops', name: 'Shops on TailorMate' },
      { id: 'contact', label: 'Contact', name: 'Contact TailorMate' },
    ],
    [
      { id: 'account', label: 'Account', name: 'Account' },
      { id: 'terms', label: 'Terms', name: 'Terms and privacy' },
      { id: 'records', label: 'Records', name: 'Your records' },
      { id: 'delete', label: 'Delete', name: 'Delete account' },
      { id: 'signout', label: 'Sign out', name: 'Sign out' },
    ],
  ]
  const visibleMenu = user?.is_demo_account
    ? menu
        .map((group) =>
          group.filter((item) =>
            ['language', 'about', 'tutorial', 'shops', 'contact', 'install', 'records', 'signout'].includes(item.id),
          ),
        )
        .filter((group) => group.length > 0)
    : menu

  useEffect(() => {
    let cancelled = false

    fetchPresence()
      .then((presence) => {
        if (!cancelled) {
          setStateOptions(presence.state_options)
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (user?.is_demo_account) {
      return
    }

    let cancelled = false

    fetchReferral()
      .then((referral) => {
        if (cancelled) {
          return
        }
        setReferralCode(referral.code)
        setReferralLink(referral.link)
        setReferralSignedUp(referral.signed_up)
        setReferralPaid(referral.paid)
        setThreshold(referral.threshold || 5)
        setSuccessful(referral.successful)
        setProgress(referral.progress)
        setMonthsPending(referral.months_pending)
        setMonthsApproved(referral.months_approved)
        setReferralHistory(referral.history ?? [])
      })
      .catch((err) => {
        if (!cancelled) {
          setReferralError(firstError(err))
        }
      })

    return () => {
      cancelled = true
    }
  }, [user?.is_demo_account])

  useEffect(() => {
    if (!business?.has_logo) {
      return
    }

    let cancelled = false
    fetchShopLogo()
      .then((url) => {
        if (!cancelled) {
          setLogoUrl(url)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLogoUrl(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [business?.has_logo])

  async function onLogo(file: File | undefined) {
    if (!file) {
      return
    }

    setLogoError('')
    try {
      const next = await uploadShopLogo(file)
      setUser(next)
      setLogoUrl(await fetchShopLogo())
    } catch (err) {
      setLogoError(firstError(err))
    }
  }

  async function onSaveAccount(event: FormEvent) {
    event.preventDefault()
    setAccountError('')
    setAccountSaved(false)
    setAccountBusy(true)

    try {
      const next = await updateProfile({
        name: name.trim(),
        email: email.trim(),
        marketing_consent: marketing,
      })
      setUser(next)
      setAccountSaved(true)
    } catch (err) {
      setAccountError(firstError(err))
    } finally {
      setAccountBusy(false)
    }
  }

  async function onSaveShop(event: FormEvent) {
    event.preventDefault()
    setShopError('')
    setShopSaved(false)
    setShopBusy(true)

    try {
      const next = await updateBusiness({
        name: shopName.trim(),
        phone: phone.trim(),
        whatsapp_phone: whatsappPhone.trim() || undefined,
        country: business?.country ?? 'NG',
        state: stateName,
        address: address.trim(),
        measurement_unit: unit,
        currency: currency.trim().toUpperCase() || 'NGN',
        receipt_header: receiptHeader.trim(),
        receipt_footer: receiptFooter.trim(),
        signature_name: signatureName.trim(),
      })
      setUser(next)
      setShopSaved(true)
    } catch (err) {
      setShopError(firstError(err))
    } finally {
      setShopBusy(false)
    }
  }

  async function onDownloadRecords() {
    setExportError('')
    setExportBusy(true)
    try {
      await downloadShopRecords()
    } catch (err) {
      setExportError(firstError(err))
    } finally {
      setExportBusy(false)
    }
  }

  async function onLogout() {
    setLogoutBusy(true)
    try {
      await logout()
    } finally {
      setLogoutBusy(false)
    }
  }

  async function onDeleteAccount(event: FormEvent) {
    event.preventDefault()
    setDeleteError('')

    const ok = window.confirm(
      'Delete your account and all shop data forever? This cannot be undone.',
    )

    if (!ok) {
      return
    }

    setDeleteBusy(true)

    try {
      await deleteAccount(deletePassword)
      clearUser()
    } catch (err) {
      setDeleteError(firstError(err))
      setDeleteBusy(false)
    }
  }

  return (
    <div className="more-layout">
      <nav className="more-nav" aria-label={t('more.title')}>
        {visibleMenu.map((group) => (
          <div className="more-nav-group" key={group[0].id}>
            {group.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={section === item.id ? 'page' : undefined}
                aria-label={item.name}
                data-tone={item.id === 'delete' ? 'danger' : undefined}
                onClick={() => {
                  setSection(item.id)
                  window.scrollTo({ top: 0 })
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="more-panel">
      {section === 'language' && <section className="card muted-card">
        <h2 className="section-title">{t('language')}</h2>
        <form className="form">
          <LanguageSelect hideLabel />
        </form>
        <p className="status">{t('language.note')}</p>
      </section>}

      {section === 'about' && <section className="card muted-card">
        <h2 className="section-title">About the app</h2>
        <p className="lede">
          TailorMate keeps one shop’s customers, measurements, jobs, payments,
          and expenses on the phone.
        </p>
        <p className="status">
          Built by{' '}
          <a href="https://www.gitsystemng.com" target="_blank" rel="noreferrer">
            gitsystemng
          </a>
        </p>
      </section>}

      {section === 'tutorial' && <section className="card muted-card">
        <h2 className="section-title">How to use</h2>
        <p className="status">
          Short walkthrough of customers, measurements, Smart capture, jobs,
          payments, and WhatsApp.
        </p>
        <button type="button" className="secondary" onClick={onShowTutorial}>
          Open tutorial
        </button>
      </section>}

      {section === 'invite' && <section className="card muted-card">
        <h2 className="section-title">Invite a shop</h2>
        <p className="lede">Bring another tailor onto TailorMate.</p>
        <p className="status">
          Invite {threshold} shops and get 1 month FREE!
        </p>
        {referralError ? (
          <p className="form-error" role="alert">
            {referralError}
          </p>
        ) : (
          <>
            <p className="status">Your code: {referralCode || '…'}</p>
            <div className="form">
              <label>
                Invite link
                <input readOnly value={referralLink} />
              </label>
            </div>
            <p className="status">
              {progress} / {threshold} successful referrals toward the next free
              month.
              {progress === 0
                ? ''
                : ` ${threshold - progress} more to earn it.`}
            </p>
            <div className="referral-progress" aria-hidden="true">
              <span
                style={{
                  width: `${Math.min(100, (progress / threshold) * 100)}%`,
                }}
              />
            </div>
            <p className="status">
              {referralSignedUp} registered. {referralPaid} paid. {successful}{' '}
              counting now. {monthsPending} free{' '}
              {monthsPending === 1 ? 'month' : 'months'} waiting for the admin.{' '}
              {monthsApproved} free {monthsApproved === 1 ? 'month' : 'months'}{' '}
              approved.
            </p>
            {referralHistory.length > 0 && (
              <ul className="activity-list">
                {referralHistory.map((row) => (
                  <li key={row.id}>
                    <p>
                      <strong>{row.shop_name || 'Shop'}</strong> · {row.status_label}
                    </p>
                    <p className="status">
                      Registered{' '}
                      {row.registered_at
                        ? new Date(row.registered_at).toLocaleDateString()
                        : '—'}
                      {row.paid_at
                        ? ` · Paid ${new Date(row.paid_at).toLocaleDateString()}`
                        : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="row-actions">
              <button
                type="button"
                className="secondary"
                disabled={!referralCode}
                onClick={() => {
                  void navigator.clipboard.writeText(referralCode).then(
                    () => setReferralCopied('code'),
                    () => setReferralCopied(''),
                  )
                }}
              >
                {referralCopied === 'code' ? 'Code copied' : 'Copy code'}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={!referralLink}
                onClick={() => {
                  void navigator.clipboard.writeText(inviteMessage(referralCode, referralLink)).then(
                    () => setReferralCopied('link'),
                    () => setReferralCopied(''),
                  )
                }}
              >
                {referralCopied === 'link' ? 'Invite copied' : 'Copy invitation'}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={!referralLink}
                onClick={() => {
                  const text = inviteMessage(referralCode, referralLink)
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(text)}`,
                    '_blank',
                    'noopener,noreferrer',
                  )
                }}
              >
                WhatsApp
              </button>
              {typeof navigator.share === 'function' && (
                <button
                  type="button"
                  className="secondary"
                  disabled={!referralLink}
                  onClick={() => {
                    void navigator.share({
                      title: 'TailorMate',
                      text: inviteMessage(referralCode, referralLink),
                      url: referralLink,
                    })
                  }}
                >
                  Share
                </button>
              )}
            </div>
          </>
        )}
      </section>}

      {section === 'review' && <ShopReviewCard />}

      {section === 'shops' && (
        <CommunityPanel
          part="shops"
          readOnly={user?.is_demo_account}
          defaultName={user?.name ?? ''}
          defaultContact={user?.email ?? ''}
        />
      )}

      {section === 'contact' && (
        <CommunityPanel
          part="contact"
          readOnly={user?.is_demo_account}
          defaultName={user?.name ?? ''}
          defaultContact={user?.email ?? ''}
        />
      )}

      {section === 'shop' && <section className="card muted-card">
        <h2 className="section-title">Shop settings</h2>
        <form className="form" onSubmit={onSaveShop}>
          <label>
            Shop name
            <input
              value={shopName}
              onChange={(event) => setShopName(event.target.value)}
              required
            />
          </label>

          <label>
            Shop phone
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </label>

          <label>
            State
            <select
              value={stateName}
              onChange={(event) => setStateName(event.target.value)}
              required
            >
              <option value="">Choose a state</option>
              {stateOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
              {stateName && !stateOptions.includes(stateName) ? (
                <option value={stateName}>{stateName}</option>
              ) : null}
            </select>
          </label>

          <label>
            WhatsApp (optional)
            <input
              type="tel"
              inputMode="tel"
              value={whatsappPhone}
              onChange={(event) => setWhatsappPhone(event.target.value)}
              placeholder="Same as shop phone if empty"
            />
          </label>

          <fieldset className="unit-field">
            <legend>Measurement unit</legend>
            <label className="choice">
              <input
                type="radio"
                name="unit"
                checked={unit === 'in'}
                onChange={() => setUnit('in')}
              />
              Inches
            </label>
            <label className="choice">
              <input
                type="radio"
                name="unit"
                checked={unit === 'cm'}
                onChange={() => setUnit('cm')}
              />
              Centimetres
            </label>
          </fieldset>

          <label>
            Currency
            <input
              value={currency}
              onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              maxLength={3}
              required
            />
          </label>

          <label>
            Shop address
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              maxLength={240}
              placeholder="12 Allen Avenue, Ikeja"
            />
          </label>

          <label>
            Message of patronage
            <input
              value={receiptHeader}
              onChange={(event) => setReceiptHeader(event.target.value)}
              maxLength={240}
              placeholder="Thank you for your patronage"
            />
          </label>
          <p className="status">
            The receipt prints this message, the shop address, the account
            email, and the logo.
          </p>

          <label>
            Receipt footer (optional)
            <input
              value={receiptFooter}
              onChange={(event) => setReceiptFooter(event.target.value)}
              maxLength={240}
              placeholder="No refund after collection"
            />
          </label>

          <label>
            Signature name
            <input
              value={signatureName}
              onChange={(event) => setSignatureName(event.target.value)}
              maxLength={80}
              placeholder="Name signed on receipts"
            />
          </label>

          <label>
            Shop logo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => void onLogo(event.target.files?.[0])}
            />
          </label>
          {logoUrl && (
            <img className="shop-logo" src={logoUrl} alt="Shop logo" />
          )}
          {logoError && (
            <p className="form-error" role="alert">
              {logoError}
            </p>
          )}

          {shopError && (
            <p className="form-error" role="alert">
              {shopError}
            </p>
          )}
          {shopSaved && <p className="status">Shop settings saved.</p>}

          <button type="submit" className="primary" disabled={shopBusy}>
            {shopBusy ? 'Saving…' : 'Save shop'}
          </button>
        </form>
      </section>}

      {section === 'catalogue' && <section className="card muted-card">
        <h2 className="section-title">Design catalogue</h2>
        <p className="lede">
          Keep the styles this shop sews, with front, back, and side photos and the usual price.
        </p>
        <button type="button" className="secondary" onClick={onOpenCatalogue}>
          Open catalogue
        </button>
      </section>}

      {section === 'fields' && <MeasurementFieldsSettings />}

      {section === 'plan' && <SubscriptionBillingCard />}

      {section === 'account' && <section className="card muted-card">
        <h2 className="section-title">Account</h2>
        <form className="form" onSubmit={onSaveAccount}>
          <label>
            Your name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              required
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label className="choice">
            <input
              type="checkbox"
              checked={marketing}
              onChange={(event) => setMarketing(event.target.checked)}
            />
            Email me TailorMate tips, news and offers. You can turn this off
            any time.
          </label>

          {accountError && (
            <p className="form-error" role="alert">
              {accountError}
            </p>
          )}
          {accountSaved && <p className="status">Account saved.</p>}

          <button type="submit" className="primary" disabled={accountBusy}>
            {accountBusy ? 'Saving…' : 'Save account'}
          </button>
        </form>
      </section>}

      {section === 'install' && <section className="card muted-card">
        <h2 className="section-title">Install app</h2>
        <p className="status">
          The Install button stays on this page and on the top of the app. Use
          it any time, even after the browser’s first notice is gone.
        </p>
        <InstallButton variant="block" />
        <p className="status">
          If the button does not open an install box, add {appName} from the
          browser:
        </p>
        <ul className="plain-list">
          <li>
            <strong>Android Chrome:</strong> menu (⋮) → Install app / Add to
            Home screen
          </li>
          <li>
            <strong>iPhone Safari:</strong> Share → Add to Home Screen
          </li>
        </ul>
        <p className="status">
          After that it opens like an app. Saving still needs internet.
        </p>
      </section>}

      {section === 'signout' && <section className="card muted-card">
        <h2 className="section-title">Sign out</h2>
        <button
          type="button"
          className="secondary danger"
          onClick={onLogout}
          disabled={logoutBusy || deleteBusy}
        >
          {logoutBusy ? 'Signing out…' : 'Sign out'}
        </button>
      </section>}

      {section === 'terms' && <section className="card muted-card">
        <h2 className="section-title">Terms and privacy</h2>
        <p className="lede">
          <a href="/terms.pdf" target="_blank" rel="noreferrer" type="application/pdf">
            Terms
          </a>
          {' · '}
          <a href="/privacy-notice.pdf" target="_blank" rel="noreferrer" type="application/pdf">
            Privacy notice
          </a>
        </p>
      </section>}

      {section === 'records' && <section className="card muted-card">
        <h2 className="section-title">Your records</h2>
        <p className="lede">
          Download every client, measurement, job, payment, and expense as a
          spreadsheet. A single client’s file is on that client’s page. Do this
          before you delete the account.
        </p>
        {exportError && (
          <p className="form-error" role="alert">
            {exportError}
          </p>
        )}
        <button
          type="button"
          className="secondary"
          onClick={onDownloadRecords}
          disabled={exportBusy}
        >
          {exportBusy ? 'Preparing…' : 'Download my records'}
        </button>
      </section>}

      {section === 'delete' && <section className="card muted-card">
        <h2 className="section-title">Delete account</h2>
        <p className="lede">
          This permanently removes your login, shop, clients, measurements,
          jobs, payments, expenses, logo, catalogue photos, and feedback sent
          from this login. Archived clients are removed as well.
        </p>
        <form className="form" onSubmit={onDeleteAccount}>
          <label>
            Confirm with your password
            <input
              type="password"
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {deleteError && (
            <p className="form-error" role="alert">
              {deleteError}
            </p>
          )}

          <button
            type="submit"
            className="secondary danger"
            disabled={deleteBusy || !deletePassword}
          >
            {deleteBusy ? 'Deleting…' : 'Delete my account'}
          </button>
        </form>
      </section>}
      </div>
    </div>
  )
}
