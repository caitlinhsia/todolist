import { json, ready, vapid } from './_push.mjs';

export function GET() {
  return ready() ? json({ key: vapid().publicKey }) : json({ error: 'setup' }, 503);
}
