import { useEffect, useState, type FormEvent } from 'react'
import {
  cancelEmailCampaign,
  confirmEmailCampaign,
  createEmailCampaign,
  fetchEmailDashboard,
  firstError,
  listEmailAutomations,
  listEmailCampaigns,
  listEmailLogs,
  listEmailSegments,
  listEmailTemplates,
  testEmailTemplate,
  updateEmailAutomation,
  updateEmailTemplate,
  type EmailAutomation,
  type EmailCampaign,
  type EmailDashboard,
  type EmailLogRow,
  type EmailSegment,
  type EmailTemplate,
} from '../api'

type Panel =
  | 'overview'
  | 'automations'
  | 'segments'
  | 'templates'
  | 'campaigns'
  | 'logs'

export default function AdminEmailPage() {
  const [panel, setPanel] = useState<Panel>('overview')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dashboard, setDashboard] = useState<EmailDashboard | null>(null)
  const [automations, setAutomations] = useState<EmailAutomation[]>([])
  const [segments, setSegments] = useState<EmailSegment[]>([])
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [variables, setVariables] = useState<string[]>([])
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([])
  const [logs, setLogs] = useState<EmailLogRow[]>([])
  const [campaignName, setCampaignName] = useState('')
  const [campaignSubject, setCampaignSubject] = useState('')
  const [campaignBody, setCampaignBody] = useState('')
  const [campaignSegment, setCampaignSegment] = useState('all_active')
  const [campaignCategory, setCampaignCategory] = useState<'marketing' | 'transactional'>(
    'transactional',
  )
  const [editTemplate, setEditTemplate] = useState<EmailTemplate | null>(null)
  const [testEmail, setTestEmail] = useState('')

  async function reload() {
    setBusy(true)
    setError('')
    try {
      const [dash, autos, segs, tmpl, camps, logRows] = await Promise.all([
        fetchEmailDashboard(),
        listEmailAutomations(),
        listEmailSegments(),
        listEmailTemplates(),
        listEmailCampaigns(),
        listEmailLogs(),
      ])
      setDashboard(dash)
      setAutomations(autos)
      setSegments(segs)
      setTemplates(tmpl.templates)
      setVariables(tmpl.variables.length ? tmpl.variables : dash.variables)
      setCampaigns(camps)
      setLogs(logRows)
      if (!campaignSegment && segs[0]) {
        setCampaignSegment(segs[0].key)
      }
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void reload()
  }, [])

  async function onToggleAutomation(row: EmailAutomation) {
    setBusy(true)
    setError('')
    try {
      const updated = await updateEmailAutomation(row.kind, { enabled: !row.enabled })
      setAutomations((prev) => prev.map((item) => (item.kind === updated.kind ? updated : item)))
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  async function onSaveTemplate(event: FormEvent) {
    event.preventDefault()
    if (!editTemplate) return
    setBusy(true)
    setError('')
    try {
      const updated = await updateEmailTemplate(editTemplate.id, {
        name: editTemplate.name,
        subject: editTemplate.subject,
        body_text: editTemplate.body_text,
        is_active: editTemplate.is_active,
      })
      setTemplates((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      setEditTemplate(null)
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  async function onTestTemplate(event: FormEvent) {
    event.preventDefault()
    if (!editTemplate || !testEmail.trim()) return
    setBusy(true)
    setError('')
    try {
      await testEmailTemplate(editTemplate.id, testEmail.trim())
      await reload()
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  async function onCreateCampaign(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await createEmailCampaign({
        name: campaignName.trim(),
        subject: campaignSubject.trim(),
        body_text: campaignBody.trim(),
        segment: campaignSegment,
        category: campaignCategory,
      })
      setCampaignName('')
      setCampaignSubject('')
      setCampaignBody('')
      await reload()
      setPanel('campaigns')
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  async function onConfirmCampaign(id: number) {
    if (!window.confirm('Send this campaign to the current segment?')) return
    setBusy(true)
    setError('')
    try {
      await confirmEmailCampaign(id)
      await reload()
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  async function onCancelCampaign(id: number) {
    setBusy(true)
    setError('')
    try {
      await cancelEmailCampaign(id)
      await reload()
    } catch (err) {
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  const selectedSegment = segments.find((row) => row.key === campaignSegment)

  return (
    <section className="card">
      <h1>Email Automation Centre</h1>
      <p className="lede">
        Lifecycle notices, segments, templates, and manual campaigns. Uses the existing shop mail
        transport.
      </p>

      <nav className="admin-nav" aria-label="Email centre panels">
        {(
          [
            ['overview', 'Overview'],
            ['automations', 'Automations'],
            ['segments', 'Segments'],
            ['templates', 'Templates'],
            ['campaigns', 'Campaigns'],
            ['logs', 'Logs'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={panel === key}
            onClick={() => setPanel(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {panel === 'overview' && dashboard && (
        <>
          <h2 className="section-title">Today</h2>
          <p>
            Sent {dashboard.sent_today} · Failed {dashboard.failed_today} · Queued campaigns{' '}
            {dashboard.campaigns_queued}
          </p>
          <p>
            Automations {dashboard.automations_enabled}/{dashboard.automations_total} · Templates{' '}
            {dashboard.templates} · Marketing consent {dashboard.marketing_consent}
          </p>
          <p className="lede">
            Mailer {dashboard.mailer} · From {dashboard.from.name} &lt;{dashboard.from.address}&gt;
          </p>
          <button type="button" disabled={busy} onClick={() => void reload()}>
            Refresh
          </button>
        </>
      )}

      {panel === 'automations' && (
        <>
          <h2 className="section-title">Lifecycle automations</h2>
          <p className="lede">
            Trial conversion emails only go to Free + expired shops. Subscribers never get them.
          </p>
          <div className="admin-list">
            {automations.map((row) => (
              <div key={row.kind} className="admin-list-row" style={{ display: 'block' }}>
                <div className="admin-list-main">
                  <strong>{row.name}</strong>
                  <span className="status">{row.enabled ? 'On' : 'Off'}</span>
                </div>
                <p className="admin-list-meta">{row.description}</p>
                <p className="admin-list-meta">
                  Kind {row.kind} · Offset days {row.offset_days}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onToggleAutomation(row)}
                >
                  {row.enabled ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {panel === 'segments' && (
        <>
          <h2 className="section-title">Audience segments</h2>
          <div className="admin-list">
            {segments.map((row) => (
              <div key={row.key} className="admin-list-row" style={{ display: 'block' }}>
                <div className="admin-list-main">
                  <strong>{row.label}</strong>
                  <span className="status">{row.count}</span>
                </div>
                <p className="admin-list-meta">{row.description}</p>
                <p className="admin-list-meta">{row.key}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {panel === 'templates' && (
        <>
          <h2 className="section-title">Templates</h2>
          <p className="lede">Variables: {variables.map((item) => `{{${item}}}`).join(' ')}</p>
          <div className="admin-list">
            {templates.map((row) => (
              <button
                key={row.id}
                type="button"
                className="admin-list-row"
                onClick={() => setEditTemplate(row)}
              >
                <div className="admin-list-main">
                  <strong>{row.name}</strong>
                  <span className="status">{row.is_active ? 'Active' : 'Off'}</span>
                </div>
                <p className="admin-list-meta">{row.subject}</p>
              </button>
            ))}
          </div>

          {editTemplate && (
            <form className="form" onSubmit={(event) => void onSaveTemplate(event)}>
              <h2 className="section-title">Edit template</h2>
              <label>
                Name
                <input
                  value={editTemplate.name}
                  onChange={(event) =>
                    setEditTemplate({ ...editTemplate, name: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                Subject
                <input
                  value={editTemplate.subject}
                  onChange={(event) =>
                    setEditTemplate({ ...editTemplate, subject: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                Body
                <textarea
                  rows={10}
                  value={editTemplate.body_text}
                  onChange={(event) =>
                    setEditTemplate({ ...editTemplate, body_text: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={editTemplate.is_active}
                  onChange={(event) =>
                    setEditTemplate({ ...editTemplate, is_active: event.target.checked })
                  }
                />{' '}
                Active
              </label>
              <button type="submit" disabled={busy}>
                Save template
              </button>
              <button type="button" disabled={busy} onClick={() => setEditTemplate(null)}>
                Cancel
              </button>
            </form>
          )}

          {editTemplate && (
            <form className="form" onSubmit={(event) => void onTestTemplate(event)}>
              <h2 className="section-title">Send test</h2>
              <label>
                Email
                <input
                  type="email"
                  value={testEmail}
                  onChange={(event) => setTestEmail(event.target.value)}
                  required
                />
              </label>
              <button type="submit" disabled={busy}>
                Send test email
              </button>
            </form>
          )}
        </>
      )}

      {panel === 'campaigns' && (
        <>
          <h2 className="section-title">Create campaign</h2>
          <form className="form" onSubmit={(event) => void onCreateCampaign(event)}>
            <label>
              Name
              <input
                value={campaignName}
                onChange={(event) => setCampaignName(event.target.value)}
                required
              />
            </label>
            <label>
              Subject
              <input
                value={campaignSubject}
                onChange={(event) => setCampaignSubject(event.target.value)}
                required
              />
            </label>
            <label>
              Segment
              <select
                value={campaignSegment}
                onChange={(event) => setCampaignSegment(event.target.value)}
              >
                {segments.map((row) => (
                  <option key={row.key} value={row.key}>
                    {row.label} ({row.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select
                value={campaignCategory}
                onChange={(event) =>
                  setCampaignCategory(event.target.value as 'marketing' | 'transactional')
                }
              >
                <option value="transactional">Transactional (no marketing consent)</option>
                <option value="marketing">Marketing (consent required)</option>
              </select>
            </label>
            <p className="lede">
              Estimated recipients:{' '}
              {campaignCategory === 'marketing'
                ? 'consent-filtered at send time'
                : (selectedSegment?.count ?? 0)}
            </p>
            <label>
              Body
              <textarea
                rows={8}
                value={campaignBody}
                onChange={(event) => setCampaignBody(event.target.value)}
                required
              />
            </label>
            <button type="submit" disabled={busy}>
              Save draft
            </button>
          </form>

          <h2 className="section-title">Campaigns</h2>
          <div className="admin-list">
            {campaigns.map((row) => (
              <div key={row.id} className="admin-list-row" style={{ display: 'block' }}>
                <div className="admin-list-main">
                  <strong>{row.name}</strong>
                  <span className="status">{row.status}</span>
                </div>
                <p className="admin-list-meta">
                  {row.subject} · {row.segment} · {row.category}
                </p>
                <p className="admin-list-meta">
                  Recipients {row.recipient_count} · Sent {row.sent_count} · Failed{' '}
                  {row.failed_count}
                </p>
                {row.status === 'draft' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onConfirmCampaign(row.id)}
                  >
                    Confirm & send
                  </button>
                )}
                {(row.status === 'queued' || row.status === 'sending' || row.status === 'draft') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onCancelCampaign(row.id)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {panel === 'logs' && (
        <>
          <h2 className="section-title">Recent email logs</h2>
          <div className="admin-list">
            {logs.map((row) => (
              <div key={row.id} className="admin-list-row" style={{ display: 'block' }}>
                <div className="admin-list-main">
                  <strong>{row.subject}</strong>
                  <span className="status">{row.status}</span>
                </div>
                <p className="admin-list-meta">
                  {row.email} · {row.category}
                  {row.automation_kind ? ` · ${row.automation_kind}` : ''}
                </p>
                {row.error && <p className="form-error">{row.error}</p>}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
