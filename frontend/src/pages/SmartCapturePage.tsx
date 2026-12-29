import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  createCustomer,
  createJob,
  createMeasurement,
  createPayment,
  firstError,
  getCustomer,
  listMeasurementTemplates,
  scanSlipPhoto,
  scanText,
  todayDate,
  transcribeVoice,
  updateCustomer,
  type CapturedClient,
  type Customer,
  type CustomerJob,
  type MeasurementTemplate,
  type MeasurementUnit,
  type PaymentMethod,
  type SlipScanDraft,
} from '../api'
import { useAuth } from '../auth'
import { daysFromToday } from '../dates'
import HandwritingPad, {
  blankHandwriting,
  handwritingFile,
  type Handwriting,
} from '../HandwritingPad'
import { translatedFieldLabel, translatedTemplateName, useI18n } from '../i18n'
import { browserOnline, cacheGet, cachePut } from '../outbox'
import VoiceRecorder from '../VoiceRecorder'

type Mode = 'photo' | 'write' | 'type' | 'voice'
type SavedDraft = { text: string; writing: Handwriting }

const MODES: [Mode, string][] = [
  ['photo', 'Photo'],
  ['write', 'Write'],
  ['type', 'Type'],
  ['voice', 'Voice'],
]

const EMPTY_DRAFT: SlipScanDraft = {
  name: null,
  phone: null,
  gender: null,
  style: null,
  fabric: null,
  instructions: null,
  note: null,
  template_slug: 'female',
  unit: 'in',
  measurements: {},
  price: null,
  deposit: null,
  balance: null,
  delivery_date: null,
  uncertain: [],
  matched_customer: null,
  similar_customers: [],
}

function naira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
}

export default function SmartCapturePage({
  onCancel,
  onSaved,
}: {
  onCancel: () => void
  onSaved: (customer: Customer) => void
}) {
  const { user } = useAuth()
  const { t } = useI18n()
  const defaultUnit = user?.business?.measurement_unit ?? 'in'
  const draftKey = `capture:${user?.id ?? ''}`

  const [mode, setMode] = useState<Mode>('photo')
  const [step, setStep] = useState<'capture' | 'review'>('capture')
  const [templates, setTemplates] = useState<MeasurementTemplate[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // What the tailor captured
  const [photo, setPhoto] = useState<File | null>(null)
  const [writing, setWriting] = useState<Handwriting>(blankHandwriting)
  const [text, setText] = useState('')
  const [audio, setAudio] = useState<File | null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const [source, setSource] = useState<File | string | null>(null)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)

  // What will be saved
  const [candidates, setCandidates] = useState<CapturedClient[]>([])
  const [client, setClient] = useState('new')
  const [uncertain, setUncertain] = useState<string[]>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState<'male' | 'female' | ''>('')
  const [style, setStyle] = useState('')
  const [fabric, setFabric] = useState('')
  const [instructions, setInstructions] = useState('')
  const [note, setNote] = useState('')
  const [templateSlug, setTemplateSlug] = useState('female')
  const [unit, setUnit] = useState<MeasurementUnit>(defaultUnit)
  const [values, setValues] = useState<Record<string, string>>({})
  const [withOrder, setWithOrder] = useState(false)
  const [price, setPrice] = useState('')
  const [deposit, setDeposit] = useState('')
  const [statedBalance, setStatedBalance] = useState<number | null>(null)
  const [method, setMethod] = useState<PaymentMethod | ''>('')
  const [delivery, setDelivery] = useState('')

  // Parts already saved, so trying again after an error never saves them twice.
  const saved = useRef<{
    customer?: Customer
    measured?: boolean
    job?: CustomerJob
  }>({})
  const [partSaved, setPartSaved] = useState(false)

  const template = useMemo(
    () => templates.find((item) => item.slug === templateSlug) ?? null,
    [templates, templateSlug],
  )
  const hiddenValues = Object.keys(values).filter(
    (key) =>
      values[key].trim() && !template?.fields.some((field) => field.key === key),
  )
  const balance = Number(price || 0) - Number(deposit || 0)

  useEffect(() => {
    let cancelled = false

    listMeasurementTemplates(true)
      .then((rows) => {
        if (!cancelled) {
          setTemplates(rows)
        }
      })
      .catch(() => {})

    cacheGet<SavedDraft>(draftKey)
      .then((draft) => {
        if (!cancelled && draft?.writing) {
          setText(draft.text)
          setWriting(draft.writing)
          if (draft.text) {
            setMode('type')
          } else if (draft.writing.strokes.length > 0) {
            setMode('write')
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setDraftReady(true)
        }
      })

    return () => {
      cancelled = true
    }
  }, [draftKey])

  useEffect(() => {
    if (!draftReady) {
      return
    }

    const timer = window.setTimeout(() => {
      void cachePut(draftKey, { text, writing }).catch(() => {})
    }, 400)
    return () => window.clearTimeout(timer)
  }, [draftKey, draftReady, text, writing])

  const shown = step === 'review' ? source : photo
  useEffect(() => {
    if (!(shown instanceof File)) {
      setSourceUrl(null)
      return
    }

    const url = URL.createObjectURL(shown)
    setSourceUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [shown])

  function openReview(draft: SlipScanDraft, from: File | string | null) {
    const found = [
      ...(draft.matched_customer ? [draft.matched_customer] : []),
      ...draft.similar_customers,
    ]

    setSource(from)
    setCandidates(found)
    // Same phone is a safe default. A similar name is not: the tailor must choose.
    setClient(draft.matched_customer?.id ?? (found.length > 0 ? '' : 'new'))
    setUncertain(draft.uncertain)
    setName(draft.name ?? '')
    setPhone(draft.phone ?? '')
    setGender(draft.gender ?? '')
    setStyle(draft.style ?? '')
    setFabric(draft.fabric ?? '')
    setInstructions(draft.instructions ?? '')
    setNote(draft.note ?? '')
    setTemplateSlug(draft.template_slug)
    setUnit(draft.unit)
    setValues(
      Object.fromEntries(
        Object.entries(draft.measurements).map(([key, value]) => [
          key,
          String(value),
        ]),
      ),
    )
    setWithOrder(draft.price !== null)
    setPrice(draft.price === null ? '' : String(draft.price))
    setDeposit(draft.deposit === null ? '' : String(draft.deposit))
    setStatedBalance(draft.balance)
    setMethod('')
    setDelivery(draft.delivery_date ?? '')
    saved.current = {}
    setPartSaved(false)
    setError('')
    setStep('review')
    window.scrollTo(0, 0)
  }

  async function run(work: () => Promise<void>) {
    setError('')

    if (!browserOnline()) {
      setError(
        'Reading needs internet. Typed notes and writing stay on this phone until you are back online.',
      )
      return
    }

    setBusy(true)

    try {
      await work()
    } catch (err) {
      setError(
        err instanceof TypeError && err.message === 'offline'
          ? 'Connect to the internet and try again.'
          : firstError(err),
      )
    } finally {
      setBusy(false)
    }
  }

  function onTranscribe(file: File) {
    void run(async () => {
      const words = await transcribeVoice(file)
      setText((current) => (current.trim() ? `${current.trim()}\n${words}` : words))
    })
  }

  function onRead() {
    void run(async () => {
      if (mode === 'photo' && photo) {
        openReview(await scanSlipPhoto(photo), photo)
      } else if (mode === 'write') {
        const file = await handwritingFile(writing)
        openReview(await scanSlipPhoto(file), file)
      } else {
        openReview(await scanText(text.trim()), text.trim())
      }
    })
  }

  const canRead =
    mode === 'photo'
      ? photo !== null
      : mode === 'write'
        ? writing.strokes.length > 0
        : text.trim() !== ''

  function checked(key: string) {
    setUncertain((keys) => keys.filter((item) => item !== key))
  }

  function mark(key: string) {
    return uncertain.includes(key) ? (
      <span className="badge warn"> Check this</span>
    ) : null
  }

  function buildNotes(existing: string | null): string {
    const captured = [
      style.trim() && `Style: ${style.trim()}`,
      fabric.trim() && `Fabric: ${fabric.trim()}`,
      instructions.trim() && `Instructions: ${instructions.trim()}`,
      note.trim(),
    ]
      .filter(Boolean)
      .join('\n')
    const prior = (existing ?? '').trim()

    if (!captured || prior.includes(captured)) {
      return prior
    }

    return prior ? `${prior}\n${captured}` : captured
  }

  async function saveClient(): Promise<Customer> {
    if (client === 'new') {
      return createCustomer({
        name: name.trim(),
        phone: phone.trim(),
        gender,
        notes: buildNotes(null),
      })
    }

    const existing = await getCustomer(client)
    const notes = buildNotes(existing.notes)

    if (notes === (existing.notes ?? '').trim()) {
      return existing
    }

    // Only the notes change. The saved name and contacts are sent back as they are.
    return updateCustomer(client, {
      name: existing.name,
      phone: existing.phone,
      whatsapp_phone: existing.whatsapp_phone,
      email: existing.email ?? '',
      gender: existing.gender ?? '',
      address: existing.address ?? '',
      notes,
    })
  }

  async function onSave(event: FormEvent) {
    event.preventDefault()
    setError('')

    if (client === '') {
      setError('Choose whether this is a new client or one you already have.')
      return
    }
    if (client === 'new' && (!name.trim() || !phone.trim())) {
      setError('Name and mobile number are required.')
      return
    }

    const measurements: Record<string, number> = {}
    for (const field of template?.fields ?? []) {
      const raw = values[field.key]?.trim()
      if (!raw) {
        continue
      }
      const number = Number(raw)
      if (!Number.isFinite(number) || number <= 0) {
        setError(
          t('measure.positive', {
            field: translatedFieldLabel(t, field.key, field.label),
          }),
        )
        return
      }
      measurements[field.key] = number
    }

    const hasMeasurements = Object.keys(measurements).length > 0
    if (!hasMeasurements && !withOrder) {
      setError('Enter at least one measurement, or create an order.')
      return
    }

    const paid = Number(deposit || 0)
    const finishDays = delivery ? daysFromToday(delivery) : -1
    if (withOrder) {
      if (!style.trim()) {
        setError('Enter the style. It is used as the order name.')
        return
      }
      if (!(Number(price) > 0)) {
        setError('Enter the price for this order.')
        return
      }
      if (finishDays < 0 || finishDays > 365) {
        setError('Choose a delivery date from today up to one year ahead.')
        return
      }
      if (!(paid >= 0) || paid > Number(price)) {
        setError('The deposit cannot be more than the price.')
        return
      }
      if (paid > 0 && !method) {
        setError('Choose how the deposit was paid.')
        return
      }
    }

    setBusy(true)
    const done = saved.current

    try {
      const customer = done.customer ?? (await saveClient())
      done.customer = customer

      if (hasMeasurements && template && !done.measured) {
        await createMeasurement(customer.id, {
          template_slug: template.slug,
          template_id: template.id,
          template_name: template.name,
          taken_on: todayDate(),
          unit,
          values: measurements,
        })
        done.measured = true
      }

      if (withOrder) {
        done.job ??= await createJob(customer.id, {
          title: style.trim(),
          agreed_amount: price,
          service_date: delivery,
          finish_days: finishDays,
          status: 'pending',
        })

        if (paid > 0 && method) {
          await createPayment(customer.id, {
            amount: deposit,
            paid_on: todayDate(),
            method,
            customer_job_id: done.job.id,
            note: 'Deposit',
          })
        }
      }

      await cachePut(draftKey, { text: '', writing: blankHandwriting }).catch(
        () => {},
      )
      onSaved(customer)
    } catch (err) {
      setPartSaved(done.customer !== undefined)
      setError(firstError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <button
        type="button"
        className="link back-link"
        onClick={() => {
          // Write now: leaving cancels the delayed draft save.
          if (draftReady) {
            void cachePut(draftKey, { text, writing }).catch(() => {})
          }
          onCancel()
        }}
      >
        Back to clients
      </button>
      <h1>Smart capture</h1>

      {step === 'capture' && (
        <div className="form">
          <p className="lede">
            Photo a slip, write, type or speak. We fill the form, you check it,
            then you save.
          </p>

          <div className="admin-nav" role="group" aria-label="Capture with">
            {MODES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                disabled={busy}
                onClick={() => {
                  setMode(key)
                  setError('')
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'photo' && (
            <>
              <label>
                Slip photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
                />
              </label>
              {sourceUrl && (
                <img
                  className="capture-source"
                  src={sourceUrl}
                  alt="Slip preview"
                />
              )}
            </>
          )}

          {mode === 'write' && (
            <HandwritingPad value={writing} onChange={setWriting} />
          )}

          {mode === 'voice' && (
            <>
              <VoiceRecorder audio={audio} onAudio={setAudio} />
              {audio && (
                <button
                  type="button"
                  className={text.trim() ? 'secondary' : 'primary'}
                  disabled={busy}
                  onClick={() => onTranscribe(audio)}
                >
                  {busy ? 'Working…' : 'Turn into text'}
                </button>
              )}
            </>
          )}

          {(mode === 'type' || (mode === 'voice' && text !== '')) && (
            <label>
              {mode === 'voice'
                ? 'What we heard. Correct any wrong word or number.'
                : 'Your note'}
              <textarea
                rows={7}
                maxLength={4000}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Ada Okafor 0803 123 4567, lace gown, bust 36, waist 28, hip 40, ₦45,000, paid 20,000, ready 15 January"
              />
            </label>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {(mode !== 'voice' || text.trim()) && (
            <button
              type="button"
              className="primary"
              disabled={busy || !canRead}
              onClick={onRead}
            >
              {busy ? 'Reading…' : 'Read and fill the form'}
            </button>
          )}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() =>
              openReview({ ...EMPTY_DRAFT, unit: defaultUnit }, null)
            }
          >
            Fill the form by hand
          </button>
          <p className="status">
            The photo, writing, note or recording is sent to an AI service so it
            can fill the form. TailorMate does not keep the photo or recording.
          </p>
        </div>
      )}

      {step === 'review' && (
        <form className="form" onSubmit={onSave}>
          <p className="lede">
            {uncertain.length > 0
              ? 'Nothing is saved yet. Look closely at the fields marked “Check this”.'
              : 'Nothing is saved yet. Check every field first.'}
          </p>

          {sourceUrl && (
            <img
              className="capture-source"
              src={sourceUrl}
              alt="What you captured"
            />
          )}
          {typeof source === 'string' && (
            <p className="capture-source capture-text">{source}</p>
          )}

          <fieldset className="capture-group" disabled={partSaved}>
            {candidates.length > 0 && (
              <fieldset className="unit-field">
                <legend>Who is this for?</legend>
                {candidates.map((item) => (
                  <label key={item.id} className="choice">
                    <input
                      type="radio"
                      name="capture-client"
                      checked={client === item.id}
                      onChange={() => setClient(item.id)}
                    />
                    {item.name} · {item.phone}
                  </label>
                ))}
                <label className="choice">
                  <input
                    type="radio"
                    name="capture-client"
                    checked={client === 'new'}
                    onChange={() => setClient('new')}
                  />
                  New client
                </label>
              </fieldset>
            )}

            {client !== 'new' && client !== '' ? (
              <p className="status">
                Their saved name and phone stay the same. The new details are
                added to their record.
              </p>
            ) : (
              <>
                <label>
                  <span>Name{mark('name')}</span>
                  <input
                    value={name}
                    maxLength={120}
                    onChange={(event) => {
                      setName(event.target.value)
                      checked('name')
                    }}
                  />
                </label>
                <label>
                  <span>Mobile number{mark('phone')}</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value)
                      checked('phone')
                    }}
                  />
                </label>
                <fieldset className="unit-field">
                  <legend>Gender{mark('gender')}</legend>
                  {(['female', 'male'] as const).map((item) => (
                    <label key={item} className="choice">
                      <input
                        type="radio"
                        name="capture-gender"
                        checked={gender === item}
                        onChange={() => {
                          setGender(item)
                          checked('gender')
                        }}
                      />
                      {item === 'female' ? 'Female' : 'Male'}
                    </label>
                  ))}
                </fieldset>
              </>
            )}

            <label>
              <span>Style{mark('style')}</span>
              <input
                value={style}
                maxLength={120}
                onChange={(event) => {
                  setStyle(event.target.value)
                  checked('style')
                }}
              />
            </label>
            <label>
              <span>Fabric{mark('fabric')}</span>
              <input
                value={fabric}
                maxLength={120}
                onChange={(event) => {
                  setFabric(event.target.value)
                  checked('fabric')
                }}
              />
            </label>
            <label>
              <span>Instructions{mark('instructions')}</span>
              <textarea
                rows={2}
                maxLength={500}
                value={instructions}
                onChange={(event) => {
                  setInstructions(event.target.value)
                  checked('instructions')
                }}
              />
            </label>
            <label>
              Other notes
              <textarea
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <p className="status">
              Style, fabric, instructions and notes go into the client's notes.
            </p>
          </fieldset>

          <h2 className="section-title">Measurements</h2>
          <label>
            {t('measure.template')}
            <select
              value={templateSlug}
              onChange={(event) => setTemplateSlug(event.target.value)}
            >
              {templates.map((item) => (
                <option key={item.id} value={item.slug}>
                  {translatedTemplateName(t, item.slug, item.name)}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="unit-field">
            <legend>
              {t('measure.unit')}
              {mark('unit')}
            </legend>
            {(['in', 'cm'] as const).map((item) => (
              <label key={item} className="choice">
                <input
                  type="radio"
                  name="capture-unit"
                  checked={unit === item}
                  onChange={() => {
                    setUnit(item)
                    checked('unit')
                  }}
                />
                {item === 'in' ? 'Inches' : 'Centimetres'}
              </label>
            ))}
          </fieldset>
          {template?.fields.map((field) => (
            <label key={field.key}>
              <span>
                {translatedFieldLabel(t, field.key, field.label)}
                {mark(field.key)}
              </span>
              <input
                inputMode="decimal"
                value={values[field.key] ?? ''}
                onChange={(event) => {
                  const next = event.target.value
                  setValues((current) => ({ ...current, [field.key]: next }))
                  checked(field.key)
                }}
              />
            </label>
          ))}
          {hiddenValues.length > 0 && (
            <p className="form-error">
              Not on this template, so not saved:{' '}
              {hiddenValues
                .map(
                  (key) =>
                    `${translatedFieldLabel(t, key, key.replaceAll('_', ' '))} ${values[key]}`,
                )
                .join(', ')}
            </p>
          )}

          <h2 className="section-title">Order</h2>
          <label className="choice">
            <input
              type="checkbox"
              checked={withOrder}
              onChange={(event) => setWithOrder(event.target.checked)}
            />
            Also create an order
          </label>
          {withOrder && (
            <>
              <label>
                <span>Price (₦){mark('price')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="0.01"
                  value={price}
                  onChange={(event) => {
                    setPrice(event.target.value)
                    checked('price')
                  }}
                />
              </label>
              <label>
                <span>Delivery date{mark('delivery_date')}</span>
                <input
                  type="date"
                  value={delivery}
                  onChange={(event) => {
                    setDelivery(event.target.value)
                    checked('delivery_date')
                  }}
                />
              </label>
              <label>
                <span>Deposit paid (₦){mark('deposit')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={deposit}
                  onChange={(event) => {
                    setDeposit(event.target.value)
                    checked('deposit')
                  }}
                />
              </label>
              {Number(deposit) > 0 && (
                <label>
                  {t('pay.method')}
                  <select
                    value={method}
                    onChange={(event) =>
                      setMethod(event.target.value as PaymentMethod | '')
                    }
                  >
                    <option value="">Choose</option>
                    <option value="cash">{t('pay.cash')}</option>
                    <option value="bank_transfer">{t('pay.transfer')}</option>
                    <option value="pos">{t('pay.pos')}</option>
                    <option value="other">{t('pay.other')}</option>
                  </select>
                </label>
              )}
              {balance >= 0 && Number(price) > 0 && (
                <p className="status">Balance to collect: {naira(balance)}</p>
              )}
              {statedBalance !== null && statedBalance !== balance && (
                <p className="form-error">
                  The note says {naira(statedBalance)} is left to pay. Check the
                  price and deposit.
                </p>
              )}
            </>
          )}

          {partSaved && (
            <p className="status">
              The client is saved. Fix the problem below and save again; nothing
              will be added twice.
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Confirm and save'}
          </button>
          {!partSaved && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setStep('capture')
                setError('')
              }}
            >
              Back to capture
            </button>
          )}
        </form>
      )}
    </section>
  )
}
