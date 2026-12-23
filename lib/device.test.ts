import { describe, expect, it } from 'vitest';
import {
  DEVICE_COOKIE,
  LEGACY_DEVICE_COOKIE,
  STUDENT_SESSION_MAX_AGE,
  newDeviceId,
  pickSessionDevice,
  readDeviceId,
} from './device';

const jar = (values: Record<string, string>) => ({
  get: (name: string) => (name in values ? { value: values[name]! } : undefined),
});
const login = Date.parse('2026-03-01T10:00:00Z');
const session = { exp: login / 1000 + STUDENT_SESSION_MAX_AGE };
const row = (created_at: string, is_active = true) => ({ device_fingerprint: 'fp', is_active, created_at });

describe('readDeviceId', () => {
  it('prefers the server cookie, then the legacy one', () => {
    const a = newDeviceId();
    const b = newDeviceId();
    expect(readDeviceId(jar({ [DEVICE_COOKIE]: a, [LEGACY_DEVICE_COOKIE]: b }))).toBe(a);
    expect(readDeviceId(jar({ [LEGACY_DEVICE_COOKIE]: b }))).toBe(b);
  });
  it('rejects malformed values', () => {
    expect(readDeviceId(jar({ [LEGACY_DEVICE_COOKIE]: 'anon' }))).toBeNull();
  });
});

describe('pickSessionDevice', () => {
  it('recovers a device bound before the session (timestamp without zone is UTC)', () => {
    expect(pickSessionDevice([row('2026-03-01T09:59:59.5')], session)).toBe('fp');
  });
  it('does not hand a newer device to an old session', () => {
    expect(pickSessionDevice([row('2026-03-05T10:00:00')], session)).toBeNull();
  });
  it('ignores inactive and ambiguous devices', () => {
    expect(pickSessionDevice([row('2026-02-01T00:00:00', false)], session)).toBeNull();
    expect(pickSessionDevice([row('2026-02-01T00:00:00'), row('2026-02-02T00:00:00')], session)).toBeNull();
  });
});
