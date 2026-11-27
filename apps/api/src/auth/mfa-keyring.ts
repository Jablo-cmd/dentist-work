import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface KeyEntry {
  id: string;
  key: Buffer;
}

/**
 * AES-256-GCM encryption of TOTP secrets with rotation support.
 *
 * New blobs are `v2.<keyId>.<base64(iv | tag | ciphertext)>` and are always written with the current key.
 * Legacy blobs (plain base64, no prefix, written before rotation existed) are tried against every key.
 * The key id is bound into the GCM additional data so a blob cannot be relabelled to another key.
 */
export class MfaKeyring {
  constructor(
    private readonly current: KeyEntry,
    private readonly previous: readonly KeyEntry[] = [],
  ) {}

  encrypt(secret: Buffer): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.current.key, iv);
    c.setAAD(Buffer.from(this.current.id));
    const enc = Buffer.concat([c.update(secret), c.final()]);
    return `v2.${this.current.id}.${Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')}`;
  }

  decrypt(blob: string): Buffer {
    if (blob.startsWith('v2.')) {
      const [, id, body] = blob.split('.');
      const entry = this.all().find((k) => k.id === id);
      if (!entry || !body) throw new Error(`MFA secret is encrypted with unknown key "${id}"`);
      return this.open(entry, Buffer.from(body, 'base64'), Buffer.from(entry.id));
    }
    const raw = Buffer.from(blob, 'base64');
    for (const k of this.all()) {
      try {
        return this.open(k, raw);
      } catch {
        /* try the next key */
      }
    }
    throw new Error('MFA secret cannot be decrypted with any configured key');
  }

  /** True when the blob is not already encrypted with the current key. */
  needsRotation(blob: string): boolean {
    return !blob.startsWith(`v2.${this.current.id}.`);
  }

  /** Decrypts with any known key and re-encrypts with the current one. */
  rotate(blob: string): string {
    return this.encrypt(this.decrypt(blob));
  }

  private all(): KeyEntry[] {
    return [this.current, ...this.previous];
  }

  private open(k: KeyEntry, raw: Buffer, aad?: Buffer): Buffer {
    const d = createDecipheriv('aes-256-gcm', k.key, raw.subarray(0, 12));
    if (aad) d.setAAD(aad);
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]);
  }
}
