import { randomBytes } from 'node:crypto';
import { MfaKeyring } from './mfa-keyring';

const k = (id: string) => ({ id, key: randomBytes(32) });
const secret = Buffer.from('JBSWY3DPEHPK3PXP-synthetic');

describe('MfaKeyring', () => {
  it('round-trips and labels blobs with the key id', () => {
    const ring = new MfaKeyring(k('k1'));
    const blob = ring.encrypt(secret);
    expect(blob.startsWith('v2.k1.')).toBe(true);
    expect(ring.decrypt(blob).equals(secret)).toBe(true);
    expect(ring.needsRotation(blob)).toBe(false);
  });

  it('after rotation, old secrets still decrypt and re-encrypt onto the new key', () => {
    const old = k('k1');
    const blob = new MfaKeyring(old).encrypt(secret);
    const ring = new MfaKeyring(k('k2'), [old]);
    expect(ring.decrypt(blob).equals(secret)).toBe(true);
    expect(ring.needsRotation(blob)).toBe(true);
    const next = ring.rotate(blob);
    expect(next.startsWith('v2.k2.')).toBe(true);
    // the new blob no longer needs the old key
    expect(new MfaKeyring(ring['current']).decrypt(next).equals(secret)).toBe(true);
  });

  it('reads legacy unprefixed blobs and rotates them', async () => {
    const { createCipheriv } = await import('node:crypto');
    const legacyKey = randomBytes(32);
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', legacyKey, iv);
    const enc = Buffer.concat([c.update(secret), c.final()]);
    const legacy = Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
    const ring = new MfaKeyring({ id: 'k1', key: legacyKey });
    expect(ring.decrypt(legacy).equals(secret)).toBe(true);
    expect(ring.needsRotation(legacy)).toBe(true);
    expect(ring.rotate(legacy).startsWith('v2.k1.')).toBe(true);
  });

  it('fails closed for an unknown key, a wrong key, tampering and a relabelled blob', () => {
    const a = k('k1');
    const blob = new MfaKeyring(a).encrypt(secret);
    expect(() => new MfaKeyring(k('k2')).decrypt(blob)).toThrow(/unknown key/);
    expect(() => new MfaKeyring({ id: 'k1', key: randomBytes(32) }).decrypt(blob)).toThrow();
    const tampered = blob.slice(0, -4) + (blob.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    expect(() => new MfaKeyring(a).decrypt(tampered)).toThrow();
    // relabel k1 -> k2 while holding both keys: AAD binding must reject it
    const b = k('k2');
    expect(() => new MfaKeyring(b, [a]).decrypt(blob.replace('v2.k1.', 'v2.k2.'))).toThrow();
    expect(() => new MfaKeyring(a).decrypt('not-a-blob')).toThrow();
  });
});
