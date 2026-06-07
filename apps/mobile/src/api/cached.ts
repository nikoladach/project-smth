import {
  deletePendingCheckIn,
  enqueueCheckIn,
  listPendingCheckIns,
  pendingCheckInCount,
  recordPendingError,
} from '../cache/checkins';
import { kvGet, kvSet } from '../cache/kv';
import {
  api,
  ApiError,
  type CheckInDto,
  type CreateCheckInBody,
  type DietProfileResponse,
  type MenuItemDto,
  type VenueDto,
} from './client';

const DIET_KEY = 'diet';
const VENUES_PREFIX = 'venues:';
const VENUE_PREFIX = 'venue:';
const MENU_PREFIX = 'menu:';
const CHECKINS_KEY = 'checkins:recent';

const DIET_TTL = 30 * 24 * 60 * 60 * 1000;     // 30d (used as offline fallback)
const VENUE_TTL = 7 * 24 * 60 * 60 * 1000;     // 7d
const MENU_TTL = 7 * 24 * 60 * 60 * 1000;      // 7d
const CHECKINS_TTL = 30 * 24 * 60 * 60 * 1000; // 30d

function bboxKey(bbox: { south: number; west: number; north: number; east: number }): string {
  // quantize to 3 decimals so nearby pans hit the same cache bucket
  const f = (n: number) => n.toFixed(3);
  return `${VENUES_PREFIX}${f(bbox.south)},${f(bbox.west)},${f(bbox.north)},${f(bbox.east)}`;
}

function isOfflineError(err: unknown): boolean {
  if (err instanceof ApiError) return err.status >= 500 || err.status === 0;
  return true; // fetch threw so assume connectivity issue
}

export const apiCached = {
  async getDiet(): Promise<DietProfileResponse | null> {
    try {
      const fresh = await api.getDiet();
      await kvSet(DIET_KEY, fresh);
      return fresh;
    } catch (err) {
      if (isOfflineError(err)) {
        return kvGet<DietProfileResponse>(DIET_KEY, DIET_TTL);
      }
      throw err;
    }
  },

  async listVenues(bbox: { south: number; west: number; north: number; east: number }) {
    const key = bboxKey(bbox);
    try {
      const fresh = await api.listVenues(bbox);
      await kvSet(key, fresh);
      return fresh;
    } catch (err) {
      if (isOfflineError(err)) {
        const cached = await kvGet<{ venues: VenueDto[] }>(key, VENUE_TTL);
        return cached ?? { venues: [] };
      }
      throw err;
    }
  },

  async getVenue(id: string): Promise<VenueDto | null> {
    try {
      const fresh = await api.getVenue(id);
      await kvSet(`${VENUE_PREFIX}${id}`, fresh);
      return fresh;
    } catch (err) {
      if (isOfflineError(err)) {
        return kvGet<VenueDto>(`${VENUE_PREFIX}${id}`, VENUE_TTL);
      }
      throw err;
    }
  },

  async listMenuItems(venueId: string) {
    try {
      const fresh = await api.listMenuItems(venueId);
      await kvSet(`${MENU_PREFIX}${venueId}`, fresh);
      return fresh;
    } catch (err) {
      if (isOfflineError(err)) {
        const cached = await kvGet<{ items: MenuItemDto[] }>(`${MENU_PREFIX}${venueId}`, MENU_TTL);
        return cached ?? { items: [] };
      }
      throw err;
    }
  },

  async listCheckIns(): Promise<{ items: CheckInDto[] }> {
    try {
      const fresh = await api.listCheckIns({ limit: 50 });
      await kvSet(CHECKINS_KEY, fresh);
      return fresh;
    } catch (err) {
      if (isOfflineError(err)) {
        const cached = await kvGet<{ items: CheckInDto[] }>(CHECKINS_KEY, CHECKINS_TTL);
        return cached ?? { items: [] };
      }
      throw err;
    }
  },

  // submit a check-in, returns:
  //   { status: 'sent', item }      accepted by server
  //   { status: 'queued', id }      stored locally, will retry
  async submitCheckIn(
    body: CreateCheckInBody,
  ): Promise<{ status: 'sent'; item: CheckInDto } | { status: 'queued'; id: string }> {
    try {
      const item = await api.createCheckIn(body);
      return { status: 'sent', item };
    } catch (err) {
      if (isOfflineError(err)) {
        const id = await enqueueCheckIn(body);
        return { status: 'queued', id };
      }
      throw err;
    }
  },

  async flushPendingCheckIns(): Promise<{ sent: number; failed: number; pending: number }> {
    const pending = await listPendingCheckIns<CreateCheckInBody>();
    let sent = 0;
    let failed = 0;
    for (const p of pending) {
      try {
        await api.createCheckIn(p.payload);
        await deletePendingCheckIn(p.id);
        sent++;
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          // permanent error (e.g. venue deleted) so drop it rather than retry forever
          await deletePendingCheckIn(p.id);
          failed++;
        } else {
          await recordPendingError(p.id, err instanceof Error ? err.message : String(err));
          failed++;
        }
      }
    }
    return { sent, failed, pending: await pendingCheckInCount() };
  },
};
