import { todayDate } from './dates'
import {
  cacheGet as readCache,
  browserOnline,
  cachePut as writeCache,
  enqueue,
  isNetworkFailure,
  listOutbox,
  noteReached,
  setOutboxReadOnly,
  shouldQueue as shouldQueueOffline,
  type OutboxItem,
} from './outbox'

export { todayDate }

let isDemoAccount = false

export function setDemoAccount(value: boolean): void {
  isDemoAccount = value
  setOutboxReadOnly(value)
}

async function cacheGet<T>(key: string): Promise<T | undefined> {
  return isDemoAccount ? undefined : (await readCache<T>(key)) ?? undefined
}

async function cachePut<T>(key: string, value: T): Promise<void> {
  if (!isDemoAccount) {
    await writeCache(key, value)
  }
}

function shouldQueue(error: unknown): boolean {
  return !isDemoAccount && shouldQueueOffline(error)
}

export type Health = {
  status: string
  app: string
}

export type Business = {
  id: string
  name: string
  phone: string
  whatsapp_phone: string | null
  country: string
  state: string | null
  address?: string | null
  measurement_unit: 'cm' | 'in'
  currency: string
  receipt_header?: string | null
  receipt_footer?: string | null
  signature_name?: string | null
  has_logo?: boolean
}

export type UserRole = 'tailor' | 'admin'

export type User = {
  id: number
  name: string
  email: string
  is_demo_account: boolean
  role: UserRole
  subscription_status?: SubscriptionStatus
  subscription_access?: SubscriptionAccess
  subscribed_until?: string | null
  last_login_at?: string | null
  marketing_consent?: boolean
  business?: Business | null
}

export type BillingPlan = {
  label: string
  amount: number
  amount_label: string
  currency: string
  days: number
  enabled: boolean
  yearly?: {
    label: string
    amount: number
    amount_label: string
    days: number
    saving_label: string | null
  } | null
}

export type SubscriptionStatus = 'free' | 'subscribed'
export type SubscriptionAccess = 'free' | 'trial' | 'subscribed' | 'expired' | 'admin'

export type PaymentStatus = 'pending' | 'success' | 'failed' | 'refunded'

export type AdminPayment = {
  id: string
  reference: string
  amount: number
  amount_label: string
  currency: string
  purpose?: string
  plan_days?: number | null
  channel: string | null
  status: PaymentStatus
  gateway_response: string | null
  failure_message: string | null
  paid_at: string | null
  refunded_at: string | null
  created_at: string | null
  user_id?: number
  owner_name?: string | null
  email?: string | null
  shop_name?: string | null
}

export type AdminShop = {
  id: number
  owner_name: string
  email: string
  shop_name: string | null
  phone: string | null
  country: string | null
  state: string | null
  created_at: string | null
  last_login_at: string | null
  suspended: boolean
  suspended_at: string | null
  marketing_consent?: boolean
  subscription_status: SubscriptionStatus
  subscription_access: SubscriptionAccess
  subscribed_until: string | null
  catalogue_free?: number
  catalogue_extra?: number
  catalogue_pack_amount?: number | null
  catalogue_used?: number
  catalogue_limit?: number
  invite_code?: string | null
  referred_by?: string | null
  referral_signed_up?: number
  referral_paid?: number
  referral_commission_label?: string
  referral_shops?: { name: string; email: string | null; paid: boolean }[]
  latest_payment_status?: PaymentStatus | null
  latest_payment_at?: string | null
  payments?: AdminPayment[]
}

export type AuthResponse = {
  token: string
  token_type: string
  user: User
}

export type ApiError = {
  message: string
  errors?: Record<string, string[]>
}

export type CustomerFinance = {
  currency: string
  total_agreed: string
  total_paid: string
  outstanding: string
  total_agreed_label: string
  total_paid_label: string
  outstanding_label: string
}

export type Customer = {
  id: string
  name: string
  phone: string
  whatsapp_phone: string
  email: string | null
  gender: 'male' | 'female' | null
  address: string | null
  notes: string | null
  whatsapp_url: string | null
  finance?: CustomerFinance
  created_at: string | null
  updated_at: string | null
}

export type PaymentMethod = 'cash' | 'bank_transfer' | 'pos' | 'other'
export type OrderStatus = 'pending' | 'in_progress' | 'completed'

export type ShopJob = {
  id: string
  customer_id: string
  customer_name: string | null
  title: string
  service_date: string
  status: OrderStatus
  outstanding_label: string
}

export type HomeDashboard = {
  outstanding: string
  outstanding_label: string
  received_week: string
  received_week_label: string
  active_jobs: number
  due_soon: number
  due_today: ShopJob[]
  upcoming_jobs: ShopJob[]
}

export type CustomerJob = {
  id: string
  customer_id: string
  title: string
  agreed_amount: string
  agreed_amount_label: string
  paid_amount: string
  paid_amount_label: string
  outstanding: string
  outstanding_label: string
  service_date: string
  status: OrderStatus
  finish_days: number | null
  created_at: string | null
}

export type Payment = {
  id: string
  customer_id: string
  customer_job_id: string | null
  job_title?: string | null
  amount: string
  amount_label: string
  paid_on: string
  method: PaymentMethod
  method_label: string
  reference: string | null
  note: string | null
  created_at: string | null
}

export type CustomerInput = {
  name: string
  phone: string
  whatsapp_phone?: string
  email?: string
  gender?: 'male' | 'female' | ''
  address?: string
  notes?: string
}

export type MeasurementUnit = 'cm' | 'in'

export type MeasurementField = {
  id: string
  key: string
  label: string
  default_label?: string
  enabled?: boolean
  sort_order: number
}

export type MeasurementTemplate = {
  id: string
  slug: string
  name: string
  fields: MeasurementField[]
}

export type MeasurementValue = {
  field_id: string
  key: string
  label: string
  value_cm: string
  value: string
  previous_value?: string
  change?: string
}

export type Measurement = {
  id: string
  customer_id: string
  taken_on: string
  unit: MeasurementUnit
  template: {
    id: string
    slug: string
    name: string
  }
  values: MeasurementValue[]
  created_at: string | null
}

const TOKEN_KEY = 'tailormate_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

function apiUrl(path: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}${path}`
}

async function parseJson(response: Response): Promise<unknown> {
  return response.json() as Promise<unknown>
}

export async function fetchHealth(): Promise<Health> {
  const response = await fetch(apiUrl('/api/health'), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })

  if (!response.ok) {
    throw new Error('unavailable')
  }

  const data = await parseJson(response)

  if (!isHealth(data)) {
    throw new Error('unavailable')
  }

  return data
}

export type StateCount = {
  state: string
  subscribers: number
}

export type PublicPresence = {
  subscribers: number
  states: StateCount[]
  state_options: string[]
  contact: {
    email: string | null
    phone: string | null
    whatsapp_url: string | null
    sms_url: string | null
  }
  social: { name: string; url: string }[]
  plan?: {
    label: string
    amount_label: string
    days: number
    trial_days?: number
  }
}

export type FeedbackNote = {
  id: string
  name: string
  contact: string
  message: string
  shop_email: string | null
  created_at: string | null
}

export async function fetchPresence(): Promise<PublicPresence> {
  const response = await fetch(apiUrl('/api/public/presence'), {
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    throw new Error('unavailable')
  }

  const data = (await parseJson(response)) as { data?: PublicPresence }

  if (!data.data || !Array.isArray(data.data.state_options)) {
    throw new Error('unavailable')
  }

  return data.data
}

export async function sendFeedback(payload: {
  name: string
  contact: string
  message: string
}): Promise<string> {
  const token = getToken()
  const response = await fetch(apiUrl('/api/public/feedback'), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = (await parseJson(response)) as { message?: string }

  return data.message ?? 'The TailorMate admin received your message.'
}

export type ReviewStatus = 'pending' | 'published' | 'rejected'

export type ShopReview = {
  id: string
  rating: number
  body: string
  status: ReviewStatus
  status_label: string
  rejection_reason: string | null
  submitted_at: string | null
}

export type PublicShopReview = {
  shop_name: string | null
  state: string | null
  rating: number
  body: string
  submitted_at: string | null
}

export type AdminShopReview = ShopReview & {
  shop_name: string | null
  state: string | null
  owner_email: string | null
  moderated_at: string | null
}

export async function fetchShopReview(): Promise<ShopReview | null> {
  const data = await apiJson<{ data: ShopReview | null }>('/api/review')

  return data.data ?? null
}

export async function saveShopReview(input: {
  rating: number
  body: string
}): Promise<ShopReview> {
  const data = await apiJson<{ data: ShopReview; message: string }>('/api/review', {
    method: 'PUT',
    body: JSON.stringify(input),
  })

  if (!data.data?.id) {
    throw new Error('bad response')
  }

  return data.data
}

export async function listAdminReviews(): Promise<AdminShopReview[]> {
  const data = await apiJson<{ data: AdminShopReview[] }>('/api/admin/reviews')

  return Array.isArray(data.data) ? data.data : []
}

export async function updateAdminReview(
  id: string,
  action: 'approve' | 'reject' | 'hide',
  reason?: string,
): Promise<AdminShopReview> {
  const data = await apiJson<{ data: AdminShopReview }>(
    `/api/admin/reviews/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify({ action, reason: reason ?? null }),
    },
  )

  return data.data
}

export async function listAdminFeedback(): Promise<FeedbackNote[]> {
  const data = await apiJson<{ data: FeedbackNote[] }>('/api/admin/feedback')

  if (!Array.isArray(data.data)) {
    throw new Error('bad response')
  }

  return data.data
}

export async function register(payload: {
  name: string
  email: string
  password: string
  password_confirmation: string
  business_name: string
  phone: string
  country: string
  state: string
  measurement_unit: 'cm' | 'in'
  currency: string
  invite_code?: string
  adult: boolean
  privacy: boolean
  terms: boolean
  marketing_consent?: boolean
}): Promise<AuthResponse> {
  return authRequest('/api/auth/register', payload)
}

export async function login(payload: {
  email: string
  password: string
}): Promise<AuthResponse> {
  return authRequest('/api/auth/login', payload)
}

export async function forgotPassword(email: string): Promise<string> {
  const data = await publicJson<{ message: string }>(
    '/api/auth/forgot-password',
    { email },
  )

  return data.message
}

export async function resetPassword(payload: {
  email: string
  token: string
  password: string
  password_confirmation: string
}): Promise<string> {
  const data = await publicJson<{ message: string }>(
    '/api/auth/reset-password',
    payload,
  )

  return data.message
}

export async function resetAdminShopPassword(
  userId: number,
  payload: { password: string; password_confirmation: string; reason: string },
): Promise<AdminShop> {
  const data = await apiJson<{ data: AdminShop; message: string }>(
    `/api/admin/shops/${userId}/password`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  )

  return data.data
}

export async function fetchMe(): Promise<User> {
  const response = await fetch(apiUrl('/api/auth/me'), {
    headers: authHeaders(),
  })

  if (response.status === 401) {
    setToken(null)
    throw new Error('unauthorized')
  }

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = await parseJson(response)

  if (!isWrappedUser(data)) {
    throw new Error('bad response')
  }

  return data.data
}

export type AdminCatalogueOffer = {
  free: number
  pack: number
  amount: number
  amount_label: string
}

export type AdminSubscriptionPrice = { monthly: number; yearly: number | null }

export type AdminAction = {
  id: string
  action: string
  target_email: string | null
  reason: string
  created_at: string
}

export async function listAdminShops(q = ''): Promise<{
  shops: AdminShop[]
  catalogue: AdminCatalogueOffer
  subscriptionPrice: AdminSubscriptionPrice | null
  actions: AdminAction[]
}> {
  const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
  const data = await apiJson<{
    data: AdminShop[]
    catalogue?: AdminCatalogueOffer
    subscription_price?: AdminSubscriptionPrice
    actions?: AdminAction[]
  }>(`/api/admin/shops${query}`)

  if (!Array.isArray(data.data)) {
    throw new Error('bad response')
  }

  return {
    shops: data.data,
    catalogue: data.catalogue ?? {
      free: 40,
      pack: 10,
      amount: 1000,
      amount_label: '₦1,000.00',
    },
    subscriptionPrice: data.subscription_price ?? null,
    actions: Array.isArray(data.actions) ? data.actions : [],
  }
}

export async function listAdminPayments(options?: {
  q?: string
  status?: PaymentStatus | ''
}): Promise<AdminPayment[]> {
  const params = new URLSearchParams()
  if (options?.q?.trim()) {
    params.set('q', options.q.trim())
  }
  if (options?.status) {
    params.set('status', options.status)
  }
  const query = params.toString() ? `?${params.toString()}` : ''
  const data = await apiJson<{ data: AdminPayment[] }>(
    `/api/admin/payments${query}`,
  )

  if (!Array.isArray(data.data)) {
    throw new Error('bad response')
  }

  return data.data
}

export async function suspendAdminShop(userId: number): Promise<AdminShop> {
  const data = await apiJson<{ data: AdminShop; message: string }>(
    `/api/admin/shops/${userId}/suspend`,
    { method: 'POST' },
  )

  return data.data
}

export async function unsuspendAdminShop(userId: number): Promise<AdminShop> {
  const data = await apiJson<{ data: AdminShop; message: string }>(
    `/api/admin/shops/${userId}/unsuspend`,
    { method: 'POST' },
  )

  return data.data
}

export async function fetchBillingPlan(): Promise<BillingPlan> {
  const data = await apiJson<{ data: BillingPlan }>('/api/billing/plan')

  if (!data.data || typeof data.data.amount !== 'number') {
    throw new Error('bad response')
  }

  return data.data
}

export async function startBillingCheckout(
  period: 'monthly' | 'yearly' = 'monthly',
): Promise<{
  authorization_url: string
  reference: string
}> {
  const data = await apiJson<{
    data: { authorization_url: string; reference: string }
  }>('/api/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ period }),
  })

  if (!data.data?.authorization_url || !data.data.reference) {
    throw new Error('bad response')
  }

  return data.data
}

export async function verifyBillingPayment(reference: string): Promise<User> {
  const data = await apiJson<{ data: User; message: string }>(
    '/api/billing/verify',
    {
      method: 'POST',
      body: JSON.stringify({ reference }),
    },
  )

  if (!isUser(data.data)) {
    throw new Error('bad response')
  }

  return data.data
}

export async function updateAdminShopState(
  userId: number,
  state: string,
): Promise<AdminShop> {
  const data = await apiJson<{ data: AdminShop; message: string }>(
    `/api/admin/shops/${userId}/state`,
    {
      method: 'PUT',
      body: JSON.stringify({ state }),
    },
  )

  return data.data
}

export async function updateAdminSubscriptionPrice(
  payload: AdminSubscriptionPrice,
): Promise<AdminSubscriptionPrice> {
  const data = await apiJson<{ data: AdminSubscriptionPrice }>(
    '/api/admin/subscription-price',
    { method: 'PUT', body: JSON.stringify(payload) },
  )

  return data.data
}

export async function updateAdminCataloguePrice(payload: {
  free: number
  pack: number
  amount: number
}): Promise<AdminCatalogueOffer> {
  const data = await apiJson<{ data: AdminCatalogueOffer }>(
    '/api/admin/catalogue-price',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  )

  return data.data
}

export type ShopReferral = {
  code: string
  link: string
  signed_up: number
  paid: number
  commission_label: string
  skip: number
  amount: number
  threshold: number
  successful: number
  progress: number
  months_pending: number
  months_approved: number
  activities: { id: string; at: string | null; summary: string }[]
  history: {
    id: string
    shop_name: string | null
    registered_at: string | null
    status: string
    status_label: string
    paid_at: string | null
  }[]
}

export type AdminReferralOffer = {
  skip: number
  amount: number
  amount_label: string
  threshold: number
}

export type AdminSalesperson = {
  id: string
  name: string
  code: string
  signed_up: number
  paid: number
  commission_label: string
  active: boolean
  shops: { name: string; email: string | null; paid: boolean }[]
}

export type AdminReferralReward = {
  id: string
  status: string
  milestone: number
  referrer_name: string | null
  referrer_email: string | null
  approved_at: string | null
  granted_until: string | null
}

export type AdminShopReferral = {
  id: string
  status: string
  status_label: string
  referrer_name: string | null
  shop_name: string | null
  registered_at: string | null
  paid_at: string | null
}

export type AdminReferralOverview = {
  codes: number
  registered: number
  successful: number
  pending_payment: number
  pending_rewards: number
  approved_rewards: number
  free_months: number
}

export type AdminReferralActivity = {
  id: string
  kind: string
  at: string | null
  summary: string
}

export async function fetchReferral(): Promise<ShopReferral> {
  const data = await apiJson<{ data: ShopReferral }>('/api/referral')

  return data.data
}

export async function listAdminReferrals(): Promise<{
  offer: AdminReferralOffer
  salespeople: AdminSalesperson[]
  rewards: AdminReferralReward[]
  referrals: AdminShopReferral[]
  overview: AdminReferralOverview
  activities: AdminReferralActivity[]
}> {
  const data = await apiJson<{
    data: {
      offer: AdminReferralOffer
      salespeople: AdminSalesperson[]
      rewards?: AdminReferralReward[]
      referrals?: AdminShopReferral[]
      overview?: AdminReferralOverview
      activities?: AdminReferralActivity[]
    }
  }>('/api/admin/referrals')

  return {
    offer: data.data.offer,
    salespeople: data.data.salespeople,
    rewards: data.data.rewards ?? [],
    referrals: data.data.referrals ?? [],
    overview: data.data.overview ?? {
      codes: 0,
      registered: 0,
      successful: 0,
      pending_payment: 0,
      pending_rewards: 0,
      approved_rewards: 0,
      free_months: 0,
    },
    activities: data.data.activities ?? [],
  }
}

export async function updateAdminReferral(payload: {
  skip: number
  amount: number
  threshold?: number
}): Promise<AdminReferralOffer> {
  const data = await apiJson<{ data: AdminReferralOffer }>('/api/admin/referrals', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

  return data.data
}

export async function createAdminSalesperson(name: string): Promise<AdminSalesperson> {
  const data = await apiJson<{ data: AdminSalesperson }>('/api/admin/salespeople', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })

  return data.data
}

export async function approveAdminReferral(id: string): Promise<void> {
  await apiJson(`/api/admin/referrals/${id}/approve`, { method: 'POST' })
}

export async function rejectAdminReferral(id: string): Promise<void> {
  await apiJson(`/api/admin/referrals/${id}/reject`, { method: 'POST' })
}

export async function rejectAdminShopReferral(id: string): Promise<void> {
  await apiJson(`/api/admin/referrals/shops/${id}/reject`, { method: 'POST' })
}

export async function setSalespersonActive(id: string, active: boolean): Promise<void> {
  await apiJson(`/api/admin/salespeople/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ active }),
  })
}

export async function updateAdminShopSubscription(
  userId: number,
  payload: {
    subscription_status: SubscriptionStatus
    subscribed_until?: string | null
  },
): Promise<AdminShop> {
  const body: Record<string, string> = {
    subscription_status: payload.subscription_status,
  }

  if (
    payload.subscription_status === 'subscribed' &&
    payload.subscribed_until
  ) {
    body.subscribed_until = payload.subscribed_until
  }

  const data = await apiJson<{ data: AdminShop; message: string }>(
    `/api/admin/shops/${userId}/subscription`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  )

  return data.data
}

export type EmailSegment = {
  key: string
  label: string
  description: string
  count: number
}

export type EmailAutomation = {
  kind: string
  name: string
  description: string | null
  enabled: boolean
  offset_days: number
}

export type EmailTemplate = {
  id: number
  slug: string
  name: string
  subject: string
  body_text: string
  is_active: boolean
}

export type EmailCampaign = {
  id: number
  name: string
  subject: string
  body_text: string
  segment: string
  category: 'marketing' | 'transactional'
  status: string
  recipient_count: number
  sent_count: number
  failed_count: number
  confirmed_at: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export type EmailLogRow = {
  id: number
  user_id: number | null
  email: string
  subject: string
  category: string
  campaign_id: number | null
  automation_kind: string | null
  status: string
  error: string | null
  sent_at: string | null
  created_at: string
}

export type EmailDashboard = {
  sent_today: number
  failed_today: number
  campaigns_queued: number
  automations_enabled: number
  automations_total: number
  templates: number
  marketing_consent: number
  segments: Record<string, number>
  variables: string[]
  mailer: string
  from: { address: string; name: string }
}

export async function fetchEmailDashboard(): Promise<EmailDashboard> {
  const data = await apiJson<{ data: EmailDashboard }>('/api/admin/email/dashboard')
  return data.data
}

export async function listEmailSegments(): Promise<EmailSegment[]> {
  const data = await apiJson<{ data: EmailSegment[] }>('/api/admin/email/segments')
  return Array.isArray(data.data) ? data.data : []
}

export async function listEmailAutomations(): Promise<EmailAutomation[]> {
  const data = await apiJson<{ data: EmailAutomation[] }>('/api/admin/email/automations')
  return Array.isArray(data.data) ? data.data : []
}

export async function updateEmailAutomation(
  kind: string,
  payload: { enabled?: boolean; offset_days?: number },
): Promise<EmailAutomation> {
  const data = await apiJson<{ data: EmailAutomation }>(
    `/api/admin/email/automations/${encodeURIComponent(kind)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  )
  return data.data
}

export async function listEmailTemplates(): Promise<{
  templates: EmailTemplate[]
  variables: string[]
}> {
  const data = await apiJson<{ data: EmailTemplate[]; variables?: string[] }>(
    '/api/admin/email/templates',
  )
  return {
    templates: Array.isArray(data.data) ? data.data : [],
    variables: Array.isArray(data.variables) ? data.variables : [],
  }
}

export async function updateEmailTemplate(
  id: number,
  payload: Partial<Pick<EmailTemplate, 'name' | 'subject' | 'body_text' | 'is_active'>>,
): Promise<EmailTemplate> {
  const data = await apiJson<{ data: EmailTemplate }>(`/api/admin/email/templates/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  return data.data
}

export async function testEmailTemplate(id: number, email: string): Promise<void> {
  await apiJson(`/api/admin/email/templates/${id}/test`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function listEmailCampaigns(): Promise<EmailCampaign[]> {
  const data = await apiJson<{ data: EmailCampaign[] }>('/api/admin/email/campaigns')
  return Array.isArray(data.data) ? data.data : []
}

export async function createEmailCampaign(payload: {
  name: string
  subject: string
  body_text: string
  segment: string
  category: 'marketing' | 'transactional'
}): Promise<EmailCampaign> {
  const data = await apiJson<{ data: EmailCampaign }>('/api/admin/email/campaigns', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.data
}

export async function confirmEmailCampaign(id: number): Promise<EmailCampaign> {
  const data = await apiJson<{ data: EmailCampaign }>(
    `/api/admin/email/campaigns/${id}/confirm`,
    { method: 'POST' },
  )
  return data.data
}

export async function cancelEmailCampaign(id: number): Promise<EmailCampaign> {
  const data = await apiJson<{ data: EmailCampaign }>(
    `/api/admin/email/campaigns/${id}/cancel`,
    { method: 'POST' },
  )
  return data.data
}

export async function listEmailLogs(params: {
  status?: string
  category?: string
} = {}): Promise<EmailLogRow[]> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.category) query.set('category', params.category)
  const suffix = query.toString() ? `?${query}` : ''
  const data = await apiJson<{ data: EmailLogRow[] }>(`/api/admin/email/logs${suffix}`)
  return Array.isArray(data.data) ? data.data : []
}

export async function updateShopMarketingConsent(
  userId: number,
  consent: boolean,
): Promise<void> {
  await apiJson(`/api/admin/email/shops/${userId}/consent`, {
    method: 'PUT',
    body: JSON.stringify({ consent }),
  })
}

export async function updateProfile(payload: {
  name: string
  email: string
  marketing_consent?: boolean
}): Promise<User> {
  const data = await apiJson<{ data: User }>('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

  if (!isWrappedUser(data)) {
    throw new Error('bad response')
  }

  return data.data
}

export async function updateBusiness(payload: {
  name: string
  phone: string
  whatsapp_phone?: string
  country: string
  state: string
  measurement_unit: 'cm' | 'in'
  currency: string
  address?: string
  receipt_header?: string
  receipt_footer?: string
  signature_name?: string
}): Promise<User> {
  const body: Record<string, string> = {
    name: payload.name,
    phone: payload.phone,
    country: payload.country,
    state: payload.state,
    measurement_unit: payload.measurement_unit,
    currency: payload.currency,
    address: payload.address?.trim() ?? '',
    receipt_header: payload.receipt_header?.trim() ?? '',
    receipt_footer: payload.receipt_footer?.trim() ?? '',
    signature_name: payload.signature_name?.trim() ?? '',
  }

  if (payload.whatsapp_phone?.trim()) {
    body.whatsapp_phone = payload.whatsapp_phone.trim()
  }

  const data = await apiJson<{ data: User }>('/api/business', {
    method: 'PUT',
    body: JSON.stringify(body),
  })

  if (!isWrappedUser(data)) {
    throw new Error('bad response')
  }

  return data.data
}

export async function downloadShopRecords(): Promise<void> {
  const response = await fetch(apiUrl('/api/business/export'), {
    headers: authHeaders(),
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const header = response.headers.get('Content-Disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(header)
  link.href = url
  link.download = match?.[1] ?? 'tailormate-records.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function deleteAccount(password: string): Promise<void> {
  await apiJson<{ message: string }>('/api/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password }),
  })

  setToken(null)
}

export async function logout(): Promise<void> {
  const token = getToken()

  if (!token) {
    return
  }

  await fetch(apiUrl('/api/auth/logout'), {
    method: 'POST',
    headers: authHeaders(),
  })

  setToken(null)
}

function mergeById<T extends { id: string }>(incoming: T[], existing: T[]): T[] {
  const seen = new Set(incoming.map((row) => row.id))
  return [...incoming, ...existing.filter((row) => !seen.has(row.id))]
}

function applyUpdates<T extends { id: string }>(rows: T[], updates: T[]): T[] {
  const latest = new Map(updates.map((row) => [row.id, row]))
  return rows.map((row) => latest.get(row.id) ?? row)
}

async function rememberRow<T extends { id: string }>(key: string, row: T): Promise<void> {
  const rows = (await cacheGet<T[]>(key)) ?? []
  await cachePut(key, mergeById([row], rows))
}

async function pendingSnapshots<T extends { id: string }>(
  kind: string,
  belongs?: (item: OutboxItem) => boolean,
): Promise<T[]> {
  if (isDemoAccount) {
    return []
  }

  const items = await listOutbox()

  return items
    .filter((item) => item.kind === kind && (!belongs || belongs(item)))
    .map((item) => item.snapshot)
    .filter((row): row is T => {
      return typeof row === 'object' && row !== null && 'id' in row && typeof row.id === 'string'
    })
}

async function saveOrQueue<T extends { id: string }>(options: {
  id: string
  recordId: string
  kind: string
  path: string
  method: 'POST' | 'PUT'
  body: Record<string, unknown>
  snapshot: T
  cacheKey?: string
  recordKey?: string
}): Promise<T> {
  const queue = async () => {
    await enqueue({
      id: options.id,
      recordId: options.recordId,
      kind: options.kind,
      path: options.path,
      method: options.method,
      body: options.body,
      snapshot: options.snapshot,
      cacheKey: options.cacheKey,
      recordKey: options.recordKey,
      at: Date.now(),
      status: 'pending',
      error: '',
    })

    if (options.cacheKey) {
      await rememberRow(options.cacheKey, options.snapshot)
    }

    return options.snapshot
  }

  if (!browserOnline()) {
    return queue()
  }

  try {
    const data = await apiJson<{ data: T }>(options.path, {
      method: options.method,
      headers: { 'Idempotency-Key': options.id },
      body: JSON.stringify(options.body),
    })

    if (options.cacheKey) {
      await rememberRow(options.cacheKey, data.data)
    }

    return data.data
  } catch (error) {
    if (shouldQueue(error)) {
      return queue()
    }

    throw error
  }
}

function localCustomer(id: string, payload: CustomerInput): Customer {
  return {
    id,
    name: payload.name.trim(),
    phone: payload.phone.trim(),
    whatsapp_phone: payload.whatsapp_phone?.trim() || payload.phone.trim(),
    email: payload.email?.trim() || null,
    gender: payload.gender || null,
    address: payload.address?.trim() || null,
    notes: payload.notes?.trim() || null,
    whatsapp_url: '',
    created_at: null,
    updated_at: null,
  }
}

export async function listCustomers(q = ''): Promise<Customer[]> {
  const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''

  try {
  const data = await apiJson<{ data: Customer[] }>(`/api/customers${query}`)

  if (!Array.isArray(data.data) || !data.data.every(isCustomer)) {
    throw new Error('bad response')
  }

  if (!q.trim()) {
    await cachePut('customers', data.data)
  }

  const pending = await pendingSnapshots<Customer>('customer.create')
  const updates = await pendingSnapshots<Customer>('customer.update')
  const rows = applyUpdates(mergeById(pending, data.data), updates)
  return q.trim() ? rows.filter(matchesCustomer(q)) : rows
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = (await cacheGet<Customer[]>('customers')) ?? []
    const pending = await pendingSnapshots<Customer>('customer.create')
    const updates = await pendingSnapshots<Customer>('customer.update')
    const rows = applyUpdates(mergeById(pending, cached.filter(isCustomer)), updates)
    return q.trim() ? rows.filter(matchesCustomer(q)) : rows
  }
}

function latestPending<T extends { id: string }>(rows: T[], id: string): T | undefined {
  return rows.reduce<T | undefined>((found, row) => (row.id === id ? row : found), undefined)
}

async function pendingCustomer(id: string): Promise<Customer | undefined> {
  const edited = latestPending(await pendingSnapshots<Customer>('customer.update'), id)
  if (edited) {
    return edited
  }

  return latestPending(await pendingSnapshots<Customer>('customer.create'), id)
}

function matchesCustomer(q: string): (customer: Customer) => boolean {
  const needle = q.trim().toLowerCase()
  return (customer) =>
    customer.name.toLowerCase().includes(needle) || customer.phone.includes(needle)
}

export async function getCustomer(id: string): Promise<Customer> {
  try {
    const data = await apiJson<{ data: Customer }>(`/api/customers/${id}`)

    if (!isCustomer(data.data)) {
      throw new Error('bad response')
    }

    const pending = await pendingCustomer(id)
    if (pending) {
      return pending
    }

    await cachePut(`customer:${id}`, data.data)
    return data.data
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const pending = await pendingCustomer(id)
    if (pending) {
      return pending
    }

    const cached = await cacheGet<Customer>(`customer:${id}`)
    if (isCustomer(cached)) {
      return cached
    }

    throw error
  }
}

export type WhatsAppTemplateKey = 'hello' | 'balance_reminder' | 'outfit_ready'

export type WhatsAppTemplate = {
  key: WhatsAppTemplateKey
  label: string
  body: string
  url: string
}

export type WhatsAppTemplates = {
  phone: string
  whatsapp_number: string
  whatsapp_url: string
  templates: WhatsAppTemplate[]
}

export async function fetchWhatsAppTemplates(
  customerId: string,
): Promise<WhatsAppTemplates> {
  const data = await apiJson<{ data: WhatsAppTemplates }>(
    `/api/customers/${customerId}/whatsapp-templates`,
  )

  if (!data.data?.whatsapp_number || !Array.isArray(data.data.templates)) {
    throw new Error('bad response')
  }

  return data.data
}

export function whatsappUrlWithText(number: string, text: string): string {
  const base = `https://wa.me/${number}`
  const trimmed = text.trim()

  return trimmed === ''
    ? base
    : `${base}?text=${encodeURIComponent(trimmed)}`
}

export async function createCustomer(payload: CustomerInput): Promise<Customer> {
  const id = crypto.randomUUID()
  const saved = await saveOrQueue({
    id,
    recordId: id,
    kind: 'customer.create',
    path: '/api/customers',
    method: 'POST',
    body: { ...cleanCustomerPayload(payload), id },
    snapshot: localCustomer(id, payload),
    cacheKey: 'customers',
    recordKey: `customer:${id}`,
  })
  await cachePut(`customer:${saved.id}`, saved)
  return saved
}

export async function updateCustomer(
  id: string,
  payload: CustomerInput,
): Promise<Customer> {
  const key = crypto.randomUUID()
  const saved = await saveOrQueue({
    id: key,
    recordId: id,
    kind: 'customer.update',
    path: `/api/customers/${id}`,
    method: 'PUT',
    body: cleanCustomerPayload(payload),
    snapshot: localCustomer(id, payload),
    cacheKey: 'customers',
    recordKey: `customer:${id}`,
  })
  await cachePut(`customer:${id}`, saved)
  return saved
}

export async function archiveCustomer(id: string): Promise<void> {
  await apiJson<{ message: string }>(`/api/customers/${id}`, {
    method: 'DELETE',
  })
}

export async function eraseCustomer(id: string): Promise<void> {
  await apiJson<{ message: string }>(`/api/customers/${id}/erase`, {
    method: 'POST',
  })
}

export async function downloadCustomerRecords(id: string): Promise<void> {
  const response = await fetch(apiUrl(`/api/customers/${id}/records`), {
    headers: authHeaders(),
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const header = response.headers.get('Content-Disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(header)
  link.href = url
  link.download = match?.[1] ?? 'client-records.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function listMeasurementTemplates(
  enabledOnly = false,
): Promise<MeasurementTemplate[]> {
  const cacheKey = enabledOnly ? 'measurement-templates:enabled' : 'measurement-templates'
  const query = enabledOnly ? '?enabled_only=1' : ''

  try {
    const data = await apiJson<{ data: MeasurementTemplate[] }>(
      `/api/measurement-templates${query}`,
    )

    if (!Array.isArray(data.data)) {
      throw new Error('bad response')
    }

    await cachePut(cacheKey, data.data)
    return data.data
  } catch (error) {
    const cached = await cacheGet<MeasurementTemplate[]>(cacheKey)
    if (cached && cached.length > 0) {
      return cached
    }
    throw error
  }
}

export async function updateMeasurementTemplateFields(
  slug: string,
  fields: Array<{ key: string; label: string; enabled: boolean }>,
): Promise<MeasurementTemplate> {
  const data = await apiJson<{ data: MeasurementTemplate }>(
    `/api/measurement-templates/${slug}/fields`,
    {
      method: 'PUT',
      body: JSON.stringify({ fields }),
    },
  )

  if (!data.data?.slug) {
    throw new Error('bad response')
  }

  return data.data
}

export async function listMeasurements(
  customerId: string,
  unit?: MeasurementUnit,
): Promise<Measurement[]> {
  const query = unit ? `?unit=${unit}` : ''
  const key = `measurements:${customerId}`

  try {
    const data = await apiJson<{ data: Measurement[] }>(
      `/api/customers/${customerId}/measurements${query}`,
    )

    if (!Array.isArray(data.data)) {
      throw new Error('bad response')
    }

    await cachePut(key, data.data)
    return mergeById(
      await pendingSnapshots<Measurement>('measurement.create', (item) =>
        item.path.startsWith(`/api/customers/${customerId}/`),
      ),
      data.data,
    )
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = (await cacheGet<Measurement[]>(key)) ?? []
    return mergeById(
      await pendingSnapshots<Measurement>('measurement.create', (item) =>
        item.path.startsWith(`/api/customers/${customerId}/`),
      ),
      cached,
    )
  }
}

export async function getMeasurement(
  customerId: string,
  measurementId: string,
  unit?: MeasurementUnit,
): Promise<Measurement> {
  const query = unit ? `?unit=${unit}` : ''

  try {
  const data = await apiJson<{ data: Measurement }>(
    `/api/customers/${customerId}/measurements/${measurementId}${query}`,
  )

  if (!isMeasurement(data.data)) {
    throw new Error('bad response')
  }

  await cachePut(`measurement:${measurementId}`, data.data)
  return data.data
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = await cacheGet<Measurement>(`measurement:${measurementId}`)
    if (isMeasurement(cached)) {
      return cached
    }

    const pending = (
      await pendingSnapshots<Measurement>('measurement.create')
    ).find((item) => item.id === measurementId)
    if (pending) {
      return pending
    }

    throw error
  }
}

export type CapturedClient = { id: string; name: string; phone: string }

export type SlipScanDraft = {
  name: string | null
  phone: string | null
  gender: 'male' | 'female' | null
  style: string | null
  fabric: string | null
  instructions: string | null
  note: string | null
  template_slug: string
  unit: MeasurementUnit
  measurements: Record<string, number>
  price: number | null
  deposit: number | null
  balance: number | null
  delivery_date: string | null
  /** Field keys the shop should check before saving. */
  uncertain: string[]
  matched_customer: CapturedClient | null
  similar_customers: CapturedClient[]
}

export async function shrinkPhoto(
  file: File,
  max: number,
  quality: number,
): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Use a JPEG, PNG, or WebP photo.')
  }

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', quality)
  })

  if (!blob) {
    throw new Error('Use a JPEG, PNG, or WebP photo.')
  }

  return new File([blob], 'photo.jpg', { type: 'image/jpeg' })
}

async function postCapture<T>(path: string, body: FormData): Promise<T> {
  if (!browserOnline()) {
    throw new TypeError('offline')
  }

  let response: Response

  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: authHeaders(),
      body,
      signal: AbortSignal.timeout(90000),
    })
  } catch (error) {
    if (isNetworkFailure(error)) {
      noteReached(false)
    }
    throw error
  }

  noteReached(true)

  if (response.status === 401) {
    setToken(null)
    throw new Error('unauthorized')
  }

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = (await parseJson(response)) as { data?: T }

  if (!data.data || typeof data.data !== 'object') {
    throw new Error('bad response')
  }

  return data.data
}

export async function scanSlipPhoto(file: File): Promise<SlipScanDraft> {
  // Big enough for handwriting, small enough for a quick 4G upload.
  const upload = await shrinkPhoto(file, 1600, 0.85).catch(() => file)
  const body = new FormData()
  body.append('image', upload)

  return postCapture<SlipScanDraft>('/api/scan/slip', body)
}

export async function scanText(text: string): Promise<SlipScanDraft> {
  const body = new FormData()
  body.append('text', text)

  return postCapture<SlipScanDraft>('/api/scan/text', body)
}

export async function transcribeVoice(audio: File): Promise<string> {
  const body = new FormData()
  body.append('audio', audio)

  return (await postCapture<{ transcript: string }>('/api/scan/voice', body))
    .transcript
}

export async function createMeasurement(
  customerId: string,
  payload: {
    template_slug: string
    template_id?: string
    template_name?: string
    taken_on: string
    unit: MeasurementUnit
    values: Record<string, number>
  },
): Promise<Measurement> {
  const id = crypto.randomUUID()
  const { template_id: templateId, template_name: templateName, ...fields } = payload
  const snapshot: Measurement = {
    id,
    customer_id: customerId,
    taken_on: payload.taken_on,
    unit: payload.unit,
    template: {
      id: templateId || payload.template_slug,
      slug: payload.template_slug,
      name: templateName || payload.template_slug,
    },
    values: Object.entries(payload.values).map(([key, amount]) => ({
      field_id: key,
      key,
      label: key,
      value_cm: String(amount),
      value: String(amount),
    })),
    created_at: null,
  }
  const saved = await saveOrQueue({
    id,
    recordId: id,
    kind: 'measurement.create',
    path: `/api/customers/${customerId}/measurements`,
    method: 'POST',
    body: { ...fields, id },
    snapshot,
    cacheKey: `measurements:${customerId}`,
    recordKey: `measurement:${id}`,
  })
  await cachePut(`measurement:${saved.id}`, saved)
  return saved
}

export async function listJobs(customerId: string): Promise<CustomerJob[]> {
  const key = `jobs:${customerId}`
  const mine = (item: OutboxItem) =>
    item.path.startsWith(`/api/customers/${customerId}/jobs`)

  try {
    const data = await apiJson<{ data: CustomerJob[] }>(
      `/api/customers/${customerId}/jobs`,
    )

    if (!Array.isArray(data.data)) {
      throw new Error('bad response')
    }

    await cachePut(key, data.data)
    return applyUpdates(
      mergeById(await pendingSnapshots<CustomerJob>('job.create', mine), data.data),
      await pendingSnapshots<CustomerJob>('job.update', mine),
    )
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = (await cacheGet<CustomerJob[]>(key)) ?? []
    return applyUpdates(
      mergeById(await pendingSnapshots<CustomerJob>('job.create', mine), cached),
      await pendingSnapshots<CustomerJob>('job.update', mine),
    )
  }
}

export async function createJob(
  customerId: string,
  payload: {
    title: string
    agreed_amount: string
    service_date: string
    status: OrderStatus
    finish_days: number
  },
): Promise<CustomerJob> {
  const id = crypto.randomUUID()
  const snapshot = localJob(id, customerId, payload)
  const saved = await saveOrQueue({
    id,
    recordId: id,
    kind: 'job.create',
    path: `/api/customers/${customerId}/jobs`,
    method: 'POST',
    body: { ...payload, id },
    snapshot,
    cacheKey: `jobs:${customerId}`,
  })
  await rememberShopJob(saved)
  return saved
}

export async function updateJob(
  customerId: string,
  jobId: string,
  payload: {
    title: string
    agreed_amount: string
    service_date: string
    status: OrderStatus
    finish_days: number
  },
): Promise<CustomerJob> {
  const key = crypto.randomUUID()
  const snapshot = localJob(jobId, customerId, payload)
  const saved = await saveOrQueue({
    id: key,
    recordId: jobId,
    kind: 'job.update',
    path: `/api/customers/${customerId}/jobs/${jobId}`,
    method: 'PUT',
    body: payload,
    snapshot,
    cacheKey: `jobs:${customerId}`,
  })
  await rememberShopJob(saved)
  return saved
}

function localJob(
  id: string,
  customerId: string,
  payload: {
    title: string
    agreed_amount: string
    service_date: string
    status: OrderStatus
    finish_days: number
  },
): CustomerJob {
  return {
    id,
    customer_id: customerId,
    title: payload.title,
    agreed_amount: payload.agreed_amount,
    agreed_amount_label: payload.agreed_amount,
    paid_amount: '0.00',
    paid_amount_label: '0.00',
    outstanding: payload.agreed_amount,
    outstanding_label: payload.agreed_amount,
    service_date: payload.service_date,
    status: payload.status,
    finish_days: payload.finish_days,
    created_at: null,
  }
}

async function rememberShopJob(job: CustomerJob): Promise<void> {
  const cached = (await cacheGet<{
    upcoming?: ShopJob[]
    overdue?: ShopJob[]
    completed?: ShopJob[]
  }>('shop-jobs')) ?? {
    upcoming: [],
    overdue: [],
    completed: [],
  }
  const row: ShopJob = {
    id: job.id,
    customer_id: job.customer_id,
    customer_name: null,
    title: job.title,
    service_date: job.service_date,
    status: job.status,
    outstanding_label: job.outstanding_label,
  }
  const removeJob = (rows: ShopJob[]) => rows.filter((item) => item.id !== job.id)
  const upcoming = removeJob(cached.upcoming ?? [])
  const overdue = removeJob(cached.overdue ?? [])
  const completed = removeJob(cached.completed ?? [])

  if (job.status === 'completed') {
    completed.push(row)
  } else if (job.service_date < todayDate()) {
    overdue.push(row)
  } else {
    upcoming.push(row)
  }

  await cachePut('shop-jobs', {
    upcoming: mergeById([row], upcoming),
    overdue,
    completed,
  })
}

export async function archiveJob(
  customerId: string,
  jobId: string,
): Promise<void> {
  await apiJson<{ message: string }>(
    `/api/customers/${customerId}/jobs/${jobId}`,
    { method: 'DELETE' },
  )
}

export type PaymentReceipt = {
  receipt_number: string
  shop_name: string
  shop_phone: string | null
  shop_address: string | null
  shop_email: string | null
  header: string | null
  footer: string | null
  logo_data_url: string | null
  signature_name: string
  date: string | null
  customer: string | null
  job: string | null
  amount_label: string
  method_label: string
  reference: string | null
  note: string | null
  agreed_label: string | null
  paid_label: string | null
  outstanding_label: string | null
  caption: string
  email: string | null
  whatsapp_url: string | null
}

export async function fetchPaymentReceipt(
  customerId: string,
  paymentId: string,
): Promise<PaymentReceipt> {
  const data = await apiJson<{ data: PaymentReceipt }>(
    `/api/customers/${customerId}/payments/${paymentId}/receipt`,
  )

  if (!data.data?.receipt_number || !data.data.shop_name) {
    throw new Error('bad response')
  }

  return data.data
}

export async function emailPaymentReceipt(
  customerId: string,
  paymentId: string,
  image: string,
): Promise<string> {
  const data = await apiJson<{ message: string }>(
    `/api/customers/${customerId}/payments/${paymentId}/receipt/email`,
    {
      method: 'POST',
      body: JSON.stringify({ image }),
    },
  )

  return data.message
}

export async function uploadShopLogo(file: File): Promise<User> {
  const body = new FormData()
  body.append('logo', file)
  const response = await fetch(apiUrl('/api/business/logo'), {
    method: 'POST',
    headers: authHeaders(),
    body,
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = await parseJson(response)
  if (!isWrappedUser(data)) {
    throw new Error('bad response')
  }

  return data.data
}

export type CatalogueStyle = {
  id: string
  name: string
  price: string
  price_label: string
  has_image: boolean
  has_back: boolean
  has_side: boolean
  has_extra?: boolean
}

export type CatalogueAllowance = {
  free: number
  extra: number
  limit: number
  used: number
  pack: number
  pack_label: string
  pack_enabled: boolean
}

export async function fetchCatalogue(): Promise<{
  styles: CatalogueStyle[]
  allowance: CatalogueAllowance
}> {
  try {
  const data = await apiJson<{
    data: CatalogueStyle[]
    allowance?: CatalogueAllowance
  }>('/api/catalogue')
  const styles = Array.isArray(data.data) ? data.data : []
  const catalogue = {
    styles,
    allowance: data.allowance ?? {
      free: 40,
      extra: 0,
      limit: 40,
      used: styles.length,
      pack: 10,
      pack_label: '₦1,000.00',
      pack_enabled: false,
    },
  }
  await cachePut('catalogue', catalogue)
  return catalogue
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = await cacheGet<{
      styles: CatalogueStyle[]
      allowance: CatalogueAllowance
    }>('catalogue')

    if (cached) {
      return cached
    }

    throw error
  }
}

export async function createCatalogueStyle(input: {
  name: string
  price: string
  image?: File | null
  imageBack?: File | null
  imageSide?: File | null
  imageExtra?: File | null
}): Promise<CatalogueStyle> {
  const body = new FormData()
  body.append('name', input.name.trim())
  body.append('price', input.price)
  if (input.image) {
    body.append('image', input.image)
  }
  if (input.imageBack) {
    body.append('image_back', input.imageBack)
  }
  if (input.imageSide) {
    body.append('image_side', input.imageSide)
  }
  if (input.imageExtra) {
    body.append('image_extra', input.imageExtra)
  }

  const response = await fetch(apiUrl('/api/catalogue'), {
    method: 'POST',
    headers: authHeaders(),
    body,
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = (await parseJson(response)) as { data?: CatalogueStyle }
  if (!data.data?.id || !data.data.name) {
    throw new Error('bad response')
  }

  return data.data
}

export async function deleteCatalogueStyle(id: string): Promise<void> {
  await apiJson(`/api/catalogue/${id}`, { method: 'DELETE' })
}

export async function startCatalogueCheckout(): Promise<{
  authorization_url: string
  reference: string
}> {
  const data = await apiJson<{
    data: { authorization_url: string; reference: string }
  }>('/api/catalogue/extra', { method: 'POST' })

  if (!data.data?.authorization_url || !data.data.reference) {
    throw new Error('bad response')
  }

  return data.data
}

export type CatalogueView = 'front' | 'back' | 'side' | 'extra'

export async function fetchCatalogueImage(
  id: string,
  view: CatalogueView = 'front',
): Promise<string | null> {
  const query = view === 'front' ? '' : `?view=${view}`
  const response = await fetch(apiUrl(`/api/catalogue/${id}/image${query}`), {
    headers: authHeaders(),
  })

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw await toApiError(response)
  }

  return URL.createObjectURL(await response.blob())
}

export async function fetchShopLogo(): Promise<string | null> {
  const response = await fetch(apiUrl('/api/business/logo'), {
    headers: authHeaders(),
  })

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = await parseJson(response)
  if (
    typeof data === 'object' &&
    data !== null &&
    'data' in data &&
    typeof data.data === 'object' &&
    data.data !== null &&
    'data_url' in data.data &&
    typeof data.data.data_url === 'string'
  ) {
    return data.data.data_url
  }

  return null
}

export async function listPayments(customerId: string): Promise<Payment[]> {
  const key = `payments:${customerId}`
  const mine = (item: OutboxItem) =>
    item.path.startsWith(`/api/customers/${customerId}/payments`)

  try {
    const data = await apiJson<{ data: Payment[] }>(
      `/api/customers/${customerId}/payments`,
    )

    if (!Array.isArray(data.data)) {
      throw new Error('bad response')
    }

    await cachePut(key, data.data)
    return mergeById(await pendingSnapshots<Payment>('payment.create', mine), data.data)
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = (await cacheGet<Payment[]>(key)) ?? []
    return mergeById(await pendingSnapshots<Payment>('payment.create', mine), cached)
  }
}

export async function createPayment(
  customerId: string,
  payload: {
    amount: string
    paid_on: string
    method: PaymentMethod
    customer_job_id?: string
    reference?: string
    note?: string
  },
): Promise<Payment> {
  const body: Record<string, string> = {
    amount: payload.amount,
    paid_on: payload.paid_on,
    method: payload.method,
  }

  if (payload.customer_job_id) {
    body.customer_job_id = payload.customer_job_id
  }

  if (payload.reference?.trim()) {
    body.reference = payload.reference.trim()
  }

  if (payload.note?.trim()) {
    body.note = payload.note.trim()
  }

  const id = crypto.randomUUID()
  const snapshot: Payment = {
    id,
    customer_id: customerId,
    customer_job_id: payload.customer_job_id ?? null,
    amount: payload.amount,
    amount_label: payload.amount,
    paid_on: payload.paid_on,
    method: payload.method,
    method_label: payload.method,
    reference: payload.reference?.trim() || null,
    note: payload.note?.trim() || null,
    created_at: null,
  }

  return saveOrQueue({
    id,
    recordId: id,
    kind: 'payment.create',
    path: `/api/customers/${customerId}/payments`,
    method: 'POST',
    body: { ...body, id },
    snapshot,
    cacheKey: `payments:${customerId}`,
  })
}

export async function archivePayment(
  customerId: string,
  paymentId: string,
): Promise<void> {
  await apiJson<{ message: string }>(
    `/api/customers/${customerId}/payments/${paymentId}`,
    { method: 'DELETE' },
  )
}

export type ExpenseCategory = {
  id: string
  slug: string
  name: string
  sort_order: number
}

export type Expense = {
  id: string
  amount: string
  amount_label: string
  spent_on: string
  description: string | null
  method: PaymentMethod
  method_label: string
  note: string | null
  category: {
    id: string
    slug: string
    name: string
  }
  created_at: string | null
}

export async function listExpenseCategories(): Promise<ExpenseCategory[]> {
  try {
    const data = await apiJson<{ data: ExpenseCategory[] }>(
      '/api/expense-categories',
    )

    if (!Array.isArray(data.data)) {
      throw new Error('bad response')
    }

    await cachePut('expense-categories', data.data)
    return data.data
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    return (await cacheGet<ExpenseCategory[]>('expense-categories')) ?? []
  }
}

export async function listExpenses(month?: string): Promise<Expense[]> {
  const query = month ? `?month=${encodeURIComponent(month)}` : ''

  try {
    const data = await apiJson<{ data: Expense[] }>(`/api/expenses${query}`)

    if (!Array.isArray(data.data)) {
      throw new Error('bad response')
    }

    if (!month) {
      await cachePut('expenses', data.data)
    }

    return mergeById(await pendingSnapshots<Expense>('expense.create'), data.data)
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = (await cacheGet<Expense[]>('expenses')) ?? []
    return mergeById(await pendingSnapshots<Expense>('expense.create'), cached)
  }
}

export async function createExpense(payload: {
  amount: string
  spent_on: string
  expense_category_id: string
  method: PaymentMethod
  description?: string
  note?: string
}): Promise<Expense> {
  const body: Record<string, string> = {
    amount: payload.amount,
    spent_on: payload.spent_on,
    expense_category_id: payload.expense_category_id,
    method: payload.method,
  }

  if (payload.description?.trim()) {
    body.description = payload.description.trim()
  }

  if (payload.note?.trim()) {
    body.note = payload.note.trim()
  }

  const id = crypto.randomUUID()
  const categories = (await cacheGet<ExpenseCategory[]>('expense-categories')) ?? []
  const category = categories.find((item) => item.id === payload.expense_category_id)
  const snapshot: Expense = {
    id,
    amount: payload.amount,
    amount_label: payload.amount,
    spent_on: payload.spent_on,
    description: payload.description?.trim() || null,
    method: payload.method,
    method_label: payload.method,
    note: payload.note?.trim() || null,
    category: {
      id: payload.expense_category_id,
      slug: category?.slug ?? '',
      name: category?.name ?? 'Expense',
    },
    created_at: null,
  }

  return saveOrQueue({
    id,
    recordId: id,
    kind: 'expense.create',
    path: '/api/expenses',
    method: 'POST',
    body: { ...body, id },
    snapshot,
    cacheKey: 'expenses',
  })
}

export async function archiveExpense(id: string): Promise<void> {
  await apiJson<{ message: string }>(`/api/expenses/${id}`, {
    method: 'DELETE',
  })
}

export async function fetchHome(): Promise<HomeDashboard> {
  try {
    const data = await apiJson<{ data: HomeDashboard }>('/api/home')

    if (!data.data || typeof data.data.active_jobs !== 'number') {
      throw new Error('bad response')
    }

    await cachePut('home', data.data)
    return data.data
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = await cacheGet<HomeDashboard>('home')
    if (cached && typeof cached.active_jobs === 'number') {
      return cached
    }

    throw error
  }
}

export async function listShopJobs(): Promise<{
  upcoming: ShopJob[]
  overdue: ShopJob[]
  completed: ShopJob[]
}> {
  try {
  const data = await apiJson<{
    data: { upcoming: ShopJob[]; overdue: ShopJob[]; completed: ShopJob[] }
  }>('/api/jobs')

  if (
    !Array.isArray(data.data?.upcoming)
    || !Array.isArray(data.data?.overdue)
    || !Array.isArray(data.data?.completed)
  ) {
    throw new Error('bad response')
  }

  await cachePut('shop-jobs', data.data)
  return withPendingShopJobs(data.data)
  } catch (error) {
    if (!shouldQueue(error)) {
      throw error
    }

    const cached = await cacheGet<{ upcoming: ShopJob[]; overdue: ShopJob[]; completed: ShopJob[] }>('shop-jobs')
    return withPendingShopJobs(cached ?? { upcoming: [], overdue: [], completed: [] })
  }
}

async function withPendingShopJobs(groups: {
  upcoming: ShopJob[]
  overdue: ShopJob[]
  completed: ShopJob[]
}): Promise<{ upcoming: ShopJob[]; overdue: ShopJob[]; completed: ShopJob[] }> {
  const customers = (await cacheGet<Customer[]>('customers')) ?? []
  const pending = (await pendingSnapshots<CustomerJob>('job.create'))
    .concat(await pendingSnapshots<CustomerJob>('job.update'))
    .map((job) => {
    const customer = customers.find((item) => item.id === job.customer_id)
    const row: ShopJob = {
      id: job.id,
      customer_id: job.customer_id,
      customer_name: customer?.name ?? null,
      title: job.title,
      service_date: job.service_date,
      status: job.status,
      outstanding_label: job.outstanding_label,
    }
    return row
  })

  const pendingIds = new Set(pending.map((row) => row.id))
  const activePending = pending.filter((row) => row.status !== 'completed')
  const completedPending = pending.filter((row) => row.status === 'completed')

  return {
    upcoming: mergeById(activePending.filter((row) => row.service_date >= todayDate()), groups.upcoming),
    overdue: mergeById(activePending.filter((row) => row.service_date < todayDate()), groups.overdue.filter((row) => !pendingIds.has(row.id))),
    completed: mergeById(completedPending, groups.completed.filter((row) => !pendingIds.has(row.id))),
  }
}

export type FinancePeriod = {
  label: string
  from: string
  to: string
  income: string
  income_label: string
  expenses: string
  expenses_label: string
  net: string
  net_label: string
}

export type FinanceSummary = {
  currency: string
  outstanding: string
  outstanding_label: string
  periods: {
    today: FinancePeriod
    week: FinancePeriod
    month: FinancePeriod
  }
}

export async function fetchFinanceSummary(): Promise<FinanceSummary> {
  const data = await apiJson<{ data: FinanceSummary }>('/api/finance/summary')

  if (!data.data?.periods?.today) {
    throw new Error('bad response')
  }

  return data.data
}

export function currentMonth(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')

  return `${now.getFullYear()}-${month}`
}

async function authRequest(
  path: string,
  body: Record<string, string | boolean | undefined>,
): Promise<AuthResponse> {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  const data = await parseJson(response)

  if (!isAuthResponse(data)) {
    throw new Error('bad response')
  }

  setToken(data.token)
  return data
}

async function publicJson<T>(
  path: string,
  body: Record<string, string>,
): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  return (await parseJson(response)) as T
}

function authHeaders(json = false): HeadersInit {
  const token = getToken()

  return {
    Accept: 'application/json',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Only refuse when the browser reports no network. Do not trust a sticky
  // "unreachable" flag — flaky mobile data often recovers on the next try.
  if (!browserOnline()) {
    throw new TypeError('offline')
  }

  let response: Response

  try {
    response = await fetch(apiUrl(path), {
      ...init,
      headers: {
        ...authHeaders(Boolean(init.body)),
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(15000),
    })
  } catch (error) {
    if (isNetworkFailure(error)) {
      noteReached(false)
    }
    throw error
  }

  noteReached(true)

  if (response.status === 401) {
    setToken(null)
    throw new Error('unauthorized')
  }

  if (!response.ok) {
    throw await toApiError(response)
  }

  return (await parseJson(response)) as T
}

function cleanCustomerPayload(payload: CustomerInput): Record<string, string> {
  const body: Record<string, string> = {
    name: payload.name.trim(),
    phone: payload.phone.trim(),
  }

  if (payload.whatsapp_phone?.trim()) {
    body.whatsapp_phone = payload.whatsapp_phone.trim()
  }

  if (payload.email?.trim()) {
    body.email = payload.email.trim()
  }

  if (payload.gender) {
    body.gender = payload.gender
  }

  if (payload.address?.trim()) {
    body.address = payload.address.trim()
  }

  if (payload.notes?.trim()) {
    body.notes = payload.notes.trim()
  }

  return body
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const data = await parseJson(response)

    if (typeof data === 'object' && data !== null && 'message' in data) {
      const message =
        typeof data.message === 'string' ? data.message : 'Something went wrong.'
      const errors =
        'errors' in data && typeof data.errors === 'object' && data.errors !== null
          ? (data.errors as Record<string, string[]>)
          : undefined

      return { message, errors }
    }
  } catch {
    // fall through
  }

  return { message: 'Something went wrong.' }
}

function isHealth(data: unknown): data is Health {
  return (
    typeof data === 'object' &&
    data !== null &&
    'status' in data &&
    'app' in data &&
    data.status === 'ok' &&
    typeof data.app === 'string' &&
    data.app.length > 0
  )
}

function isAuthResponse(data: unknown): data is AuthResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'token' in data &&
    typeof data.token === 'string' &&
    'user' in data &&
    isUser(data.user)
  )
}

function isWrappedUser(data: unknown): data is { data: User } {
  return (
    typeof data === 'object' &&
    data !== null &&
    'data' in data &&
    isUser(data.data)
  )
}

function isUser(data: unknown): data is User {
  return (
    typeof data === 'object' &&
    data !== null &&
    'id' in data &&
    'name' in data &&
    'email' in data &&
    'is_demo_account' in data &&
    typeof data.name === 'string' &&
    typeof data.email === 'string' &&
    typeof data.is_demo_account === 'boolean'
  )
}

function isCustomer(data: unknown): data is Customer {
  return (
    typeof data === 'object' &&
    data !== null &&
    'id' in data &&
    'name' in data &&
    'phone' in data &&
    'whatsapp_url' in data &&
    typeof data.id === 'string' &&
    typeof data.name === 'string' &&
    typeof data.phone === 'string' &&
    (typeof data.whatsapp_url === 'string' || data.whatsapp_url === null)
  )
}

function isMeasurement(data: unknown): data is Measurement {
  return (
    typeof data === 'object' &&
    data !== null &&
    'id' in data &&
    'customer_id' in data &&
    'taken_on' in data &&
    'values' in data &&
    typeof data.id === 'string' &&
    Array.isArray(data.values)
  )
}

export function stepForUnit(unit: MeasurementUnit): number {
  return unit === 'in' ? 0.25 : 0.5
}

export function firstError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'errors' in error) {
    const errors = error.errors as Record<string, string[]> | undefined
    if (errors) {
      const first = Object.values(errors)[0]?.[0]
      if (first) {
        return first
      }
    }
  }

  if (error instanceof TypeError && error.message === 'offline') {
    return "No network right now. Check mobile data or Wi‑Fi, then try again."
  }

  if (error instanceof TypeError || (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))) {
    return "Can't reach TailorMate. Tap Sync now or try again in a moment."
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message
    if (typeof message === 'string' && message.length > 0) {
      if (message === 'offline') {
        return "No network right now. Check mobile data or Wi‑Fi, then try again."
      }
      if (/No query results for model/i.test(message)) {
        return 'Client not found. Tap Sync now, then try again.'
      }
      return message
    }
  }

  return 'Something went wrong.'
}
