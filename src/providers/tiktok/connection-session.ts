import { z } from 'zod';
import {
  canConnectMetaAccount as canConnectWorkspaceAccount,
  getMetaConnectionUser as getConnectionUser,
  workspaceIdSchema,
} from '@/providers/meta/connection-session';

export { canConnectWorkspaceAccount, getConnectionUser, workspaceIdSchema };

export const TIKTOK_CALLBACK = '/api/connections/tiktok/callback';
export const TIKTOK_STATE_COOKIE = 'retzpost_tiktok_oauth';

const tiktokStateSchema = z.object({
  nonce: z.string().regex(/^[a-f0-9]{64}$/),
  workspaceId: workspaceIdSchema,
  userId: workspaceIdSchema,
});

export function readTikTokState(raw: string | undefined, nonce: string | null) {
  if (!raw || !nonce) return null;
  try {
    const state = tiktokStateSchema.safeParse(JSON.parse(raw));
    return state.success && state.data.nonce === nonce ? state.data : null;
  } catch {
    return null;
  }
}
