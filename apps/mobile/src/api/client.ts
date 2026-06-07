import type { ActivityLevel, Allergen, DietProfile, Goal, Sex, VerdictLevel } from '@app/shared';
import { config } from '../config';
import { tokenStore } from './tokens';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

interface FetchOptions extends RequestInit {
  auth?: boolean;
  // internal, prevents infinite refresh loops
  _retried?: boolean;
}

async function rawFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const headers = new Headers(opts.headers);
  headers.set('content-type', 'application/json');
  if (opts.auth) {
    const token = await tokenStore.getAccess();
    if (token) headers.set('authorization', `Bearer ${token}`);
  }
  const res = await fetch(`${config.apiBaseUrl}${path}`, { ...opts, headers });

  if (res.status === 401 && opts.auth && !opts._retried) {
    const refreshed = await tryRefresh();
    if (refreshed) return rawFetch<T>(path, { ...opts, _retried: true });
  }

  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    let code = 'http_error';
    let message = res.statusText;
    try {
      const body = await res.json();
      code = body.error ?? code;
      message = body.message ?? message;
    } catch {
      /* non-JSON body */
    }
    throw new ApiError(res.status, code, message);
  }
  return (await res.json()) as T;
}

let refreshing: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refresh = await tokenStore.getRefresh();
    if (!refresh) return false;
    try {
      const res = await fetch(`${config.apiBaseUrl}/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!res.ok) {
        await tokenStore.clear();
        return false;
      }
      const body = (await res.json()) as { access_token: string; refresh_token: string };
      await tokenStore.setTokens(body.access_token, body.refresh_token);
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export interface AuthResponse {
  user: { id: string; email: string; role: string };
  access_token: string;
  access_token_expires_in: number;
  refresh_token: string;
}

export interface DietProfileResponse extends DietProfile {
  custom_condition_ids: string[];
  custom_allergen_ids: string[];
  updated_at: string;
}

export interface PutDietProfileBody {
  allergens: string[];
  conditions: string[];
  limits: DietProfile['limits'];
  limit_mode: 'hard' | 'soft';
  custom_condition_ids?: string[];
  custom_allergen_ids?: string[];
  avoid_cooking_methods?: string[];
  avoid_cooking_media?: string[];
  height_cm?: number;
  weight_kg?: number;
  age?: number;
  sex?: Sex;
  activity_level?: ActivityLevel;
  goal?: Goal;
}

export const api = {
  health: () => rawFetch<{ status: string; ts: string }>('/healthz'),

  register: (body: {
    email: string;
    password: string;
    consents: Array<{ kind: 'gdpr' | 'health_data' | 'location_bg' | 'share'; version: string }>;
  }) =>
    rawFetch<AuthResponse>('/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    rawFetch<AuthResponse>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  logout: (refresh_token: string) =>
    rawFetch<void>('/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refresh_token }),
    }),

  me: () =>
    rawFetch<{
      user: { id: string; email: string; role: string };
      diet: DietProfileResponse | null;
    }>('/v1/me', { auth: true }),

  getDiet: () => rawFetch<DietProfileResponse>('/v1/me/diet', { auth: true }),

  putDiet: (body: PutDietProfileBody) =>
    rawFetch<DietProfileResponse>('/v1/me/diet', {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(body),
    }),

  listVenues: (bbox: { south: number; west: number; north: number; east: number }) =>
    rawFetch<{ venues: VenueDto[] }>(
      `/v1/venues?bbox=${bbox.south},${bbox.west},${bbox.north},${bbox.east}`,
      { auth: true },
    ),

  getVenue: (id: string) => rawFetch<VenueDto>(`/v1/venues/${id}`, { auth: true }),

  createVenue: (body: CreateVenueBody) =>
    rawFetch<VenueDto>('/v1/venues', { method: 'POST', auth: true, body: JSON.stringify(body) }),
  updateVenue: (id: string, body: UpdateVenueBody) =>
    rawFetch<VenueDto>(`/v1/venues/${id}`, { method: 'PUT', auth: true, body: JSON.stringify(body) }),
  listMyVenues: () => rawFetch<{ venues: VenueDto[] }>('/v1/venues/mine', { auth: true }),

  listMenuItems: (venueId: string) =>
    rawFetch<{ items: MenuItemDto[] }>(`/v1/venues/${venueId}/menu`, { auth: true }),

  // shared ingredient dictionary, fuzzy autocomplete across all users
  searchIngredients: (q: string, limit = 20) =>
    rawFetch<{ items: string[] }>(
      `/v1/ingredients?q=${encodeURIComponent(q)}&limit=${limit}`,
      { auth: true },
    ),
  updateMenuItem: (itemId: string, body: Partial<CreateMenuItemBody>) =>
    rawFetch<MenuItemDto>(`/v1/menu-items/${itemId}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(body),
    }),
  createMenuItem: (venueId: string, body: CreateMenuItemBody) =>
    rawFetch<MenuItemDto>(`/v1/venues/${venueId}/menu`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),

  createCheckIn: (body: CreateCheckInBody) =>
    rawFetch<CheckInDto>('/v1/check-ins', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),

  listCheckIns: (params: { since?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.since) qs.set('since', params.since);
    if (params.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return rawFetch<{ items: CheckInDto[] }>(`/v1/check-ins${q ? `?${q}` : ''}`, { auth: true });
  },
  deleteCheckIn: (id: string) =>
    rawFetch<void>(`/v1/check-ins/${id}`, { method: 'DELETE', auth: true }),

  // custom conditions
  listCustomConditions: () =>
    rawFetch<{ items: CustomConditionDto[] }>('/v1/custom-conditions', { auth: true }),
  createCustomCondition: (body: CreateCustomConditionBody) =>
    rawFetch<CustomConditionDto>('/v1/custom-conditions', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),
  updateCustomCondition: (id: string, body: Partial<CreateCustomConditionBody>) =>
    rawFetch<CustomConditionDto>(`/v1/custom-conditions/${id}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(body),
    }),
  deleteCustomCondition: (id: string) =>
    rawFetch<void>(`/v1/custom-conditions/${id}`, { method: 'DELETE', auth: true }),

  // custom allergens
  listCustomAllergens: () =>
    rawFetch<{ items: CustomAllergenDto[] }>('/v1/custom-allergens', { auth: true }),
  createCustomAllergen: (body: CreateCustomAllergenBody) =>
    rawFetch<CustomAllergenDto>('/v1/custom-allergens', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),
  updateCustomAllergen: (id: string, body: Partial<CreateCustomAllergenBody>) =>
    rawFetch<CustomAllergenDto>(`/v1/custom-allergens/${id}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(body),
    }),
  deleteCustomAllergen: (id: string) =>
    rawFetch<void>(`/v1/custom-allergens/${id}`, { method: 'DELETE', auth: true }),

  // sharing
  createShare: (body: { sharee_email: string; scopes: ShareScope[]; expires_at?: string }) =>
    rawFetch<ShareDto>('/v1/shares', { method: 'POST', auth: true, body: JSON.stringify(body) }),
  listShares: () => rawFetch<{ items: ShareDto[] }>('/v1/shares', { auth: true }),
  revokeShare: (id: string) => rawFetch<void>(`/v1/shares/${id}`, { method: 'DELETE', auth: true }),
  listIncomingShares: () => rawFetch<{ items: ShareDto[] }>('/v1/shares/incoming', { auth: true }),
  acceptShare: (id: string) =>
    rawFetch<void>(`/v1/shares/incoming/${id}/accept`, { method: 'POST', auth: true }),
  getCaregiverNow: (id: string) =>
    rawFetch<CaregiverNowDto>(`/v1/shares/incoming/${id}/now`, { auth: true }),
  caregiverCheckIns: (
    shareId: string,
    params: { from?: string; to?: string; cursor?: string; limit?: number } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.cursor) qs.set('cursor', params.cursor);
    if (params.limit) qs.set('limit', String(params.limit));
    const s = qs.toString();
    return rawFetch<{ items: CaregiverCheckInDto[]; next_cursor: string | null }>(
      `/v1/shares/incoming/${shareId}/check-ins${s ? `?${s}` : ''}`,
      { auth: true },
    );
  },
  caregiverFoodEntries: (
    shareId: string,
    params: { from?: string; to?: string; cursor?: string; limit?: number } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.cursor) qs.set('cursor', params.cursor);
    if (params.limit) qs.set('limit', String(params.limit));
    const s = qs.toString();
    return rawFetch<{ items: FoodEntryDto[]; next_cursor: string | null }>(
      `/v1/shares/incoming/${shareId}/food-entries${s ? `?${s}` : ''}`,
      { auth: true },
    );
  },
  caregiverSummary: (shareId: string, from: string, to: string) =>
    rawFetch<{
      from: string;
      to: string;
      totals: {
        kcal: number;
        carbs_g: number;
        sugar_g: number;
        sodium_mg: number;
        fat_g: number;
        sat_fat_g: number;
        protein_g: number;
      };
      entry_count: number;
    }>(`/v1/shares/incoming/${shareId}/summary?from=${from}&to=${to}`, { auth: true }),

  caregiverDiet: (shareId: string) =>
    rawFetch<CaregiverDietEditDto>(`/v1/shares/incoming/${shareId}/diet`, { auth: true }),
  putCaregiverDiet: (shareId: string, body: PutDietProfileBody) =>
    rawFetch<DietProfileResponse>(`/v1/shares/incoming/${shareId}/diet`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(body),
    }),
  // author a new custom condition/allergen ON BEHALF OF the sharer (owned by them, not the caregiver), requires the manage_diet scope
  caregiverCreateCustomCondition: (shareId: string, body: CreateCustomConditionBody) =>
    rawFetch<CustomConditionDto>(`/v1/shares/incoming/${shareId}/custom-conditions`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),
  caregiverCreateCustomAllergen: (shareId: string, body: CreateCustomAllergenBody) =>
    rawFetch<CustomAllergenDto>(`/v1/shares/incoming/${shareId}/custom-allergens`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),

  // admin (role: admin)
  adminListUsers: () => rawFetch<{ items: AdminUserDto[] }>('/v1/admin/users', { auth: true }),
  adminCreateRestaurant: (body: { email: string; password: string }) =>
    rawFetch<{ id: string; email: string; role: string }>('/v1/admin/users', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),
  adminListVenues: () => rawFetch<{ venues: AdminVenueDto[] }>('/v1/admin/venues', { auth: true }),
  adminUpdateUser: (id: string, body: { role?: string; email?: string; password?: string }) =>
    rawFetch<AdminUserDto>(`/v1/admin/users/${id}`, {
      method: 'PATCH',
      auth: true,
      body: JSON.stringify(body),
    }),
  adminDeleteUser: (id: string) =>
    rawFetch<void>(`/v1/admin/users/${id}`, { method: 'DELETE', auth: true }),
  geocode: (q: string) =>
    rawFetch<{ items: GeocodeResult[] }>(`/v1/geocode?q=${encodeURIComponent(q)}`, { auth: true }),
  reverseGeocode: (lat: number, lng: number) =>
    rawFetch<{ label: string | null }>(`/v1/geocode/reverse?lat=${lat}&lng=${lng}`, { auth: true }),
  adminListConditions: (status: CustomStatus = 'pending') =>
    rawFetch<{ items: AdminCustomConditionDto[] }>(
      `/v1/admin/custom-conditions?status=${status}`,
      { auth: true },
    ),
  adminListAllergens: (status: CustomStatus = 'pending') =>
    rawFetch<{ items: AdminCustomAllergenDto[] }>(
      `/v1/admin/custom-allergens?status=${status}`,
      { auth: true },
    ),
  adminUpdateCondition: (id: string, patch: Partial<CreateCustomConditionBody>) =>
    rawFetch<CustomConditionDto>(`/v1/admin/custom-conditions/${id}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(patch),
    }),
  adminUpdateAllergen: (id: string, patch: Partial<CreateCustomAllergenBody>) =>
    rawFetch<CustomAllergenDto>(`/v1/admin/custom-allergens/${id}`, {
      method: 'PUT',
      auth: true,
      body: JSON.stringify(patch),
    }),
  adminReviewCondition: (id: string, action: 'approve' | 'reject', review_notes?: string) =>
    rawFetch<CustomConditionDto>(`/v1/admin/custom-conditions/${id}/${action}`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(review_notes !== undefined ? { review_notes } : {}),
    }),
  adminReviewAllergen: (id: string, action: 'approve' | 'reject', review_notes?: string) =>
    rawFetch<CustomAllergenDto>(`/v1/admin/custom-allergens/${id}/${action}`, {
      method: 'POST',
      auth: true,
      body: JSON.stringify(review_notes !== undefined ? { review_notes } : {}),
    }),

  // push tokens
  registerPushToken: (body: { expo_token: string; platform: 'ios' | 'android' | 'web' }) =>
    rawFetch<void>('/v1/me/push-tokens', { method: 'POST', auth: true, body: JSON.stringify(body) }),
  // drop this device's token on logout so a signed-out phone stops getting the previous user's alerts
  // the token has brackets so it has to be encoded
  deletePushToken: (token: string) =>
    rawFetch<void>(`/v1/me/push-tokens/${encodeURIComponent(token)}`, { method: 'DELETE', auth: true }),

  // live location publish
  publishLocation: (body: { lat: number; lng: number; accuracy_m?: number; recorded_at?: string }) =>
    rawFetch<void>('/v1/me/location', { method: 'POST', auth: true, body: JSON.stringify(body) }),

  // GDPR + audit
  exportData: () =>
    rawFetch<{ filename: string; mime: string; data: string }>('/v1/me/export.docx', { auth: true }),
  deleteAccount: () => rawFetch<void>('/v1/me', { method: 'DELETE', auth: true }),
  listShareEvents: () =>
    rawFetch<{ items: ShareEventDto[] }>('/v1/me/share-events', { auth: true }),
  approveShareEvent: (id: string) =>
    rawFetch<void>(`/v1/me/share-events/${id}/approve`, { method: 'POST', auth: true }),
  revertShareEvent: (id: string) =>
    rawFetch<void>(`/v1/me/share-events/${id}/revert`, { method: 'POST', auth: true }),

  // food log
  createFoodEntry: (body: CreateFoodEntryBody) =>
    rawFetch<FoodEntryDto>('/v1/food-entries', {
      method: 'POST',
      auth: true,
      body: JSON.stringify(body),
    }),
  listFoodEntries: (
    params: { date?: string; from?: string; to?: string; venue_id?: string } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.date) qs.set('date', params.date);
    if (params.venue_id) qs.set('venue_id', params.venue_id);
    const s = qs.toString();
    return rawFetch<{ items: FoodEntryDto[] }>(`/v1/food-entries${s ? `?${s}` : ''}`, { auth: true });
  },
  deleteFoodEntry: (id: string) =>
    rawFetch<void>(`/v1/food-entries/${id}`, { method: 'DELETE', auth: true }),
  getDailySummary: (params: { from?: string; to?: string; date?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.date) qs.set('date', params.date);
    const s = qs.toString();
    return rawFetch<DailySummaryDto>(`/v1/food-entries/summary${s ? `?${s}` : ''}`, { auth: true });
  },
};

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type CustomStatus = 'pending' | 'approved' | 'rejected';

export interface CustomConditionLimits {
  carbs_per_meal_g?: number;
  sodium_per_meal_mg?: number;
  kcal_per_meal?: number;
  sugar_per_meal_g?: number;
  sat_fat_per_meal_g?: number;
  carbs_per_day_g?: number;
  sodium_per_day_mg?: number;
  kcal_per_day?: number;
  sugar_per_day_g?: number;
  sat_fat_per_day_g?: number;
  fat_per_day_g?: number;
  protein_per_day_g?: number;
}

export interface CustomConditionDto {
  id: string;
  created_by: string;
  name: string;
  notes: string | null;
  limits: CustomConditionLimits;
  banned_ingredients: string[];
  banned_allergen_aliases: string[];
  banned_cooking_methods: string[];
  banned_cooking_media: string[];
  status: CustomStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateCustomConditionBody {
  name: string;
  notes?: string;
  limits?: CustomConditionLimits;
  banned_ingredients?: string[];
  banned_allergen_aliases?: string[];
  banned_cooking_methods?: string[];
  banned_cooking_media?: string[];
}

export interface CustomAllergenDto {
  id: string;
  created_by: string;
  name: string;
  notes: string | null;
  status: CustomStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateCustomAllergenBody {
  name: string;
  notes?: string;
}

export interface CreateFoodEntryBody {
  consumed_at?: string;
  meal: Meal;
  servings?: number;
  menu_item_id?: string;
  venue_id?: string;
  name: string;
  carbs_g?: number;
  sodium_mg?: number;
  kcal?: number;
  sugar_g?: number;
  fat_g?: number;
  sat_fat_g?: number;
  protein_g?: number;
  cooking_method?: CookingMethodDto;
  cooking_medium?: CookingMediumDto;
  allergens?: Allergen[];
  image_url?: string;
}

export interface FoodEntryDto {
  id: string;
  user_id: string;
  consumed_at: string;
  meal: Meal;
  servings: number;
  menu_item_id: string | null;
  venue_id: string | null;
  venue_name: string | null;
  name: string;
  image_url: string | null;
  carbs_g: number | null;
  sodium_mg: number | null;
  kcal: number | null;
  sugar_g: number | null;
  fat_g: number | null;
  sat_fat_g: number | null;
  protein_g: number | null;
  cooking_method: CookingMethodDto | null;
  cooking_medium: CookingMediumDto | null;
  allergens: Allergen[];
}

export interface DailySummaryDto {
  from: string;
  to: string;
  totals: {
    kcal: number;
    carbs_g: number;
    sugar_g: number;
    sodium_mg: number;
    fat_g: number;
    sat_fat_g: number;
    protein_g: number;
  };
  entry_count: number;
}

export interface DietSnapshot {
  allergens: string[];
  conditions: string[];
  limits: Record<string, number>;
  limit_mode: 'hard' | 'soft';
  avoid_cooking_methods: string[];
  avoid_cooking_media: string[];
  custom_condition_names: string[];
  custom_allergen_names: string[];
}

export interface ShareEventDto {
  id: string;
  share_id: string;
  kind: 'location_read' | 'checkin_read' | 'alert_delivered' | 'diet_read' | 'diet_edit';
  payload: Record<string, unknown> & { before?: DietSnapshot; after?: DietSnapshot };
  ts: string;
  reviewed_at: string | null;
  review_action: 'approved' | 'reverted' | null;
  sharee_email: string;
  sharee_id: string | null;
  scopes: ShareScope[];
}

export type ShareScope = 'location' | 'check_ins' | 'alerts' | 'manage_diet';
export type ShareStatus = 'pending' | 'active' | 'revoked' | 'expired';

export interface ShareDto {
  id: string;
  sharer_id: string;
  sharer_email: string;
  sharee_email: string;
  sharee_id: string | null;
  scopes: ShareScope[];
  status: ShareStatus;
  expires_at: string | null;
  created_at: string;
  accepted_at: string | null;
}

export interface CaregiverCheckInDto {
  id: string;
  venue_id: string;
  venue_name: string;
  venue_kind: string;
  occurred_at: string;
  lat: number | null;
  lng: number | null;
  verdict: VerdictLevel;
  verdict_reasons: unknown[];
  consumed_item_ids: string[];
}

export interface CaregiverDietSummary {
  allergens: string[];
  conditions: string[];
  custom_conditions: Array<{
    id: string;
    name: string;
    banned_ingredients: string[];
    banned_allergen_aliases: string[];
    banned_cooking_methods: string[];
    banned_cooking_media: string[];
    limits: Record<string, number>;
  }>;
  custom_allergens: Array<{ id: string; name: string }>;
  avoid_cooking_methods: string[];
  avoid_cooking_media: string[];
  limits: Record<string, number>;
  limit_mode: 'hard' | 'soft';
}

export interface CaregiverDietEditDto {
  sharer_email: string;
  sharer_id: string;
  diet: DietProfileResponse;
  available_custom_conditions: Array<{
    id: string;
    created_by: string;
    name: string;
    status: CustomStatus;
    banned_ingredients: string[];
    banned_allergen_aliases: string[];
    banned_cooking_methods: string[];
    banned_cooking_media: string[];
    limits: CustomConditionLimits;
  }>;
  available_custom_allergens: Array<{
    id: string;
    name: string;
    status: CustomStatus;
    created_by: string;
  }>;
}

export interface CaregiverNowDto {
  sharer_id: string;
  sharer_email: string;
  scopes: ShareScope[];
  location: { lat: number; lng: number; accuracy_m: number | null; recorded_at: string } | null;
  latest_check_in: {
    id: string;
    venue_id: string;
    venue_name: string;
    occurred_at: string;
    verdict: VerdictLevel;
  } | null;
  diet: CaregiverDietSummary | null;
  today: {
    date: string;
    totals: {
      kcal: number;
      carbs_g: number;
      sugar_g: number;
      sodium_mg: number;
      fat_g: number;
      sat_fat_g: number;
      protein_g: number;
    };
    entry_count: number;
    latest_entries: FoodEntryDto[];
  } | null;
}

export type VenueKind = 'taverna' | 'restaurant' | 'fast_food' | 'cafe' | 'bar' | 'pub';

export interface VenueDto {
  id: string;
  name: string;
  kind: VenueKind;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  submitted_by?: string | null;
}

export interface CreateVenueBody {
  name?: string;
  kind: VenueKind;
  lat: number;
  lng: number;
  address?: string;
  phone?: string;
  website?: string;
  // admin-only: assign the venue to a restaurant account by email
  owner_email?: string;
}

export interface UpdateVenueBody {
  name?: string;
  kind?: VenueKind;
  lat?: number;
  lng?: number;
  address?: string;
  phone?: string;
  website?: string;
  // admin-only: reassign the venue to a restaurant account by email
  owner_email?: string;
}

export interface AdminVenueDto extends VenueDto {
  owner_email: string | null;
}

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

export interface AdminUserDto {
  id: string;
  email: string;
  role: string;
  created_at: string;
  deleted_at: string | null;
}

export interface AdminCustomConditionDto extends CustomConditionDto {
  created_by_email: string | null;
}
export interface AdminCustomAllergenDto extends CustomAllergenDto {
  created_by_email: string | null;
}

export type CookingMethodDto =
  | 'raw'
  | 'boiled'
  | 'steamed'
  | 'baked'
  | 'grilled'
  | 'pan_fried'
  | 'deep_fried'
  | 'roasted';
export type CookingMediumDto = 'none' | 'olive_oil' | 'sunflower_oil' | 'butter' | 'lard';

export interface MenuItemDto {
  id: string;
  venue_id: string;
  name_en: string;
  ingredients: string[];
  allergens: Allergen[];
  allergens_declared: boolean;
  carbs_g: number | null;
  sodium_mg: number | null;
  kcal: number | null;
  sugar_g: number | null;
  fat_g: number | null;
  sat_fat_g: number | null;
  protein_g: number | null;
  cooking_method: CookingMethodDto | null;
  cooking_medium: CookingMediumDto | null;
  image_url: string | null;
  confidence: 'verified' | 'user_submitted' | 'inferred';
}

export interface CreateMenuItemBody {
  name_en: string;
  ingredients: string[];
  allergens: Allergen[];
  allergens_declared: boolean;
  carbs_g?: number;
  sodium_mg?: number;
  kcal?: number;
  sugar_g?: number;
  fat_g?: number;
  sat_fat_g?: number;
  protein_g?: number;
  cooking_method?: CookingMethodDto;
  cooking_medium?: CookingMediumDto;
  image_url?: string;
}

export interface CreateCheckInBody {
  venue_id: string;
  occurred_at?: string;
  lat?: number;
  lng?: number;
  verdict: VerdictLevel;
  verdict_reasons: unknown[];
  consumed_item_ids?: string[];
}

export interface CheckInDto {
  id: string;
  user_id: string;
  venue_id: string;
  venue_name: string;
  venue_kind: string;
  occurred_at: string;
  lat: number | null;
  lng: number | null;
  verdict: VerdictLevel;
  verdict_reasons: unknown[];
  consumed_item_ids: string[];
}
