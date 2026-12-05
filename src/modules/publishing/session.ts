import { getToken } from 'next-auth/jwt';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

export async function getPublishingUser(req: NextRequest, workspaceId: string) {
  if (!process.env.NEXTAUTH_SECRET) return null;
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const userId = z.string().uuid().safeParse(token?.id);
  if (!userId.success) return null;

  return prisma.membership.findFirst({
    where: {
      userId: userId.data,
      workspaceId,
      role: { in: ['OWNER', 'ADMIN', 'EDITOR'] },
      user: { status: 'ACTIVE' },
    },
    select: { userId: true },
  });
}
