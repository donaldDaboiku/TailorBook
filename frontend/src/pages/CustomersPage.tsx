import { useEffect, useState } from 'react'
import { firstError, listCustomers, type Customer } from '../api'
import { useI18n } from '../i18n'
import { PendingMark } from '../SyncBanner'

export default function CustomersPage({
  onOpen,
  onCreate,
  onCapture,
  readOnly = false,
}: {
  onOpen: (id: string) => void
  onCreate: () => void
  onCapture?: () => void
  readOnly?: boolean
}) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const handle = window.setTimeout(() => {
      setLoading(true)
      listCustomers(query)
        .then((rows) => {
          if (!cancelled) {
            setCustomers(rows)
            setError('')
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(firstError(err))
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false)
          }
        })
    }, 200)

    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [query])

  return (
    <>
      <section className="card">
        <div className="row-between">
          <h1>{t('customers.title')}</h1>
          {!readOnly && (
            <div className="row-between">
              {onCapture && (
                <button type="button" className="secondary compact" onClick={onCapture}>
                  Smart capture
                </button>
              )}
              <button type="button" className="primary compact" onClick={onCreate}>
                {t('customers.add')}
              </button>
            </div>
          )}
        </div>
        <label className="search-label">
          {t('customers.search')}
          <input
            type="search"
            placeholder={t('customers.placeholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading && <p className="status">Loading customers…</p>}

      {!loading && customers.length === 0 && (
        <section className="card muted-card">
          <p>
            {readOnly
              ? 'No customers are available in this demo.'
              : 'No customers yet. Tap Add to save the first one.'}
          </p>
        </section>
      )}

      <ul className="list">
        {customers.map((customer) => (
          <li key={customer.id}>
            <button
              type="button"
              className="list-item"
              onClick={() => onOpen(customer.id)}
            >
              <span className="list-title">
                {customer.name} <PendingMark id={customer.id} />
              </span>
              <span className="list-meta">{customer.phone}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
