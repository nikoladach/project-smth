import { logger } from '../logger.js';
import { pruneInvalidTokens } from './repo.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_BATCH = 100;

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

// send a batch of Expo push notifications, fire-and-log so callers shouldnt await on the critical path
// invalid tokens (DeviceNotRegistered) get pruned
export async function sendPushBatch(messages: PushMessage[]): Promise<void> {
  for (let i = 0; i < messages.length; i += MAX_BATCH) {
    const batch = messages.slice(i, i + MAX_BATCH);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'accept-encoding': 'gzip, deflate',
        },
        body: JSON.stringify(batch),
      });
      if (!res.ok) {
        logger.warn({ status: res.status }, 'expo push http error');
        continue;
      }
      const json = (await res.json()) as {
        data?: Array<{ status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } }>;
      };
      const tickets = json.data ?? [];
      const dead: string[] = [];
      tickets.forEach((ticket, idx) => {
        if (ticket.status === 'error') {
          const code = ticket.details?.error;
          const token = batch[idx]?.to;
          if (token && (code === 'DeviceNotRegistered' || code === 'InvalidCredentials')) {
            dead.push(token);
          }
          logger.warn({ code, message: ticket.message, token }, 'expo push ticket error');
        }
      });
      if (dead.length > 0) await pruneInvalidTokens(dead);
    } catch (err) {
      logger.warn({ err }, 'expo push send failed');
    }
  }
}
