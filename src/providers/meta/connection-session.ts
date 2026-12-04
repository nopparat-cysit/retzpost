import { getToken } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

export const workspaceIdSchema = z.string().uuid();

export const metaConnectionState = z.object({
  nonce: z.string().regex(/^[a-f0-9]{64}$/),
  workspaceId: workspaceIdSchema,
  userId: workspaceIdSchema,
});

export async function getMetaConnectionUser(req: NextRequest) {
  if (!process.env.NEXTAUTH_SECRET) return null;
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const userId = workspaceIdSchema.safeParse(token?.id);
  return userId.success ? userId.data : null;
}

export async function canConnectMetaAccount({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const membership = await prisma.membership.findFirst({
    where: {
      workspaceId,
      userId,
      role: { in: ['OWNER', 'ADMIN'] },
      user: { status: 'ACTIVE' },
    },
    select: { id: true },
  });
  return Boolean(membership);
}
