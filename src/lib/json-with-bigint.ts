import { NextResponse } from 'next/server';

export function jsonWithBigInt(data: unknown, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/json');

  const body = JSON.stringify(data, (_key, value: unknown) => {
    if (typeof value !== 'bigint') return value;
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : value.toString();
  });

  return new NextResponse(body, { ...init, headers });
}
