import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { deletePushToken, upsertPushToken } from './repo.js';
import { PushTokenParam, RegisterPushTokenSchema } from './schemas.js';

export const pushTokensRouter = Router();
pushTokensRouter.use(requireAuth);

pushTokensRouter.post('/', validate(RegisterPushTokenSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof RegisterPushTokenSchema.parse>;
    await upsertPushToken({
      user_id: req.user!.id,
      expo_token: body.expo_token,
      platform: body.platform,
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

pushTokensRouter.delete('/:token', validate(PushTokenParam, 'params'), async (req, res, next) => {
  try {
    const { token } = req.params as unknown as { token: string };
    await deletePushToken({ user_id: req.user!.id, expo_token: token });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
