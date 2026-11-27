import { EnvValidationError, loadEnv } from './env';

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://u:SUPERSECRET@localhost:5432/db',
  WEB_ORIGINS: 'http://localhost:3000',
};

describe('loadEnv', () => {
  it('accepts a minimal valid development config with safe defaults', () => {
    const env = loadEnv(valid);
    expect(env.port).toBe(4000);
    expect(env.cookieSecure).toBe(false);
    expect(env.swaggerEnabled).toBe(true);
    expect(env.webOrigins).toEqual(['http://localhost:3000']);
  });

  it('fails fast when required variables are missing', () => {
    expect(() => loadEnv({})).toThrow(EnvValidationError);
  });

  it('rejects non-postgres database URLs without echoing the value', () => {
    try {
      loadEnv({ ...valid, DATABASE_URL: 'mysql://u:SUPERSECRET@h/db' });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      expect((e as Error).message).toContain('DATABASE_URL');
      expect((e as Error).message).not.toContain('SUPERSECRET');
    }
  });

  it('enforces secure settings in production', () => {
    // Production now enforces MFA by default, which needs an encryption key (see the MFA policy tests below).
    const prod = {
      ...valid,
      NODE_ENV: 'production',
      MFA_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString('base64'),
      TRUST_PROXY_HOPS: '1',
    };
    expect(() =>
      loadEnv({ ...prod, COOKIE_SECURE: 'false', WEB_ORIGINS: 'https://app.example.com' }),
    ).toThrow(/COOKIE_SECURE/);
    expect(() => loadEnv(prod)).toThrow(/https/);
    const ok = loadEnv({ ...prod, WEB_ORIGINS: 'https://app.example.com' });
    expect(ok.cookieSecure).toBe(true);
    expect(ok.swaggerEnabled).toBe(false);
    expect(() =>
      loadEnv({ ...prod, WEB_ORIGINS: 'https://a.example.com', SWAGGER_ENABLED: 'true' }),
    ).toThrow(/SWAGGER/);
  });

  it('rejects idle timeout longer than session lifetime', () => {
    expect(() =>
      loadEnv({ ...valid, SESSION_TTL_MINUTES: '30', SESSION_IDLE_TIMEOUT_MINUTES: '60' }),
    ).toThrow(/IDLE/);
  });
});

describe('MFA configuration', () => {
  const base = {
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    WEB_ORIGINS: 'http://localhost:3000',
  };
  const key = Buffer.alloc(32, 1).toString('base64');
  it('is optional and off by default', () => {
    const env = loadEnv(base);
    expect(env.mfaKey).toBeNull();
    expect(env.mfaRequiredRoles).toEqual([]);
  });
  it('validates the key length and the role list', () => {
    expect(() =>
      loadEnv({ ...base, MFA_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }),
    ).toThrow(/MFA_ENCRYPTION_KEY/);
    expect(() =>
      loadEnv({ ...base, MFA_ENCRYPTION_KEY: key, MFA_REQUIRED_ROLES: 'WIZARD' }),
    ).toThrow(/MFA_REQUIRED_ROLES/);
    expect(
      loadEnv({
        ...base,
        MFA_ENCRYPTION_KEY: key,
        MFA_REQUIRED_ROLES: 'DENTIST, ORGANISATION_OWNER',
      }).mfaRequiredRoles,
    ).toEqual(['DENTIST', 'ORGANISATION_OWNER']);
  });
  it('refuses to require MFA without an encryption key', () => {
    expect(() => loadEnv({ ...base, MFA_REQUIRED_ROLES: 'DENTIST' })).toThrow(
      /MFA_ENCRYPTION_KEY: required/,
    );
  });
});

describe('MFA policy defaults and fail-safe behaviour', () => {
  const prod = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    WEB_ORIGINS: 'https://app.example.com',
    TRUST_PROXY_HOPS: '1',
  };
  const key = Buffer.alloc(32, 3).toString('base64');

  it('defaults to enforcing the recommended roles in production, and then requires the key', () => {
    expect(() => loadEnv(prod)).toThrow(/MFA_ENCRYPTION_KEY: required/);
    const env = loadEnv({ ...prod, MFA_ENCRYPTION_KEY: key });
    expect(env.mfaPolicySource).toBe('production-default');
    expect([...env.mfaRequiredRoles].sort()).toEqual(
      [
        'BILLING_ADMINISTRATOR',
        'DENTIST',
        'ORGANISATION_OWNER',
        'PLATFORM_OWNER',
        'PRACTICE_ADMINISTRATOR',
      ].sort(),
    );
    expect(env.mfaRequiredRoles).not.toContain('RECEPTIONIST'); // phase-in is a client decision
  });

  it('refuses to switch enforcement off in production without an explicit acknowledgement', () => {
    expect(() => loadEnv({ ...prod, MFA_REQUIRED_ROLES: 'NONE' })).toThrow(/MFA_ALLOW_UNENFORCED/);
    const env = loadEnv({ ...prod, MFA_REQUIRED_ROLES: 'NONE', MFA_ALLOW_UNENFORCED: 'true' });
    expect(env.mfaPolicySource).toBe('explicitly-disabled');
    expect(env.mfaRequiredRoles).toEqual([]);
  });

  it('rejects production policies that leave out the owner or are empty lists', () => {
    expect(() =>
      loadEnv({ ...prod, MFA_ENCRYPTION_KEY: key, MFA_REQUIRED_ROLES: 'DENTIST' }),
    ).toThrow(/ORGANISATION_OWNER/);
    expect(() =>
      loadEnv({ ...prod, MFA_ENCRYPTION_KEY: key, MFA_REQUIRED_ROLES: 'ORGANISATION_OWNER' }),
    ).toThrow(/PLATFORM_OWNER/);
    expect(() => loadEnv({ ...prod, MFA_ENCRYPTION_KEY: key, MFA_REQUIRED_ROLES: ',' })).toThrow(
      /MFA_REQUIRED_ROLES/,
    );
    expect(
      loadEnv({
        ...prod,
        MFA_ENCRYPTION_KEY: key,
        MFA_REQUIRED_ROLES: 'PLATFORM_OWNER, ORGANISATION_OWNER, DENTIST',
      }).mfaPolicySource,
    ).toBe('explicit');
  });

  it('keeps development permissive so local work and tests are unaffected', () => {
    const dev = {
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      WEB_ORIGINS: 'http://localhost:3000',
    };
    expect(loadEnv(dev).mfaRequiredRoles).toEqual([]);
    expect(loadEnv(dev).mfaPolicySource).toBe('development-default');
  });
});

describe('TRUST_PROXY_HOPS', () => {
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    WEB_ORIGINS: 'https://app.example.com',
  };
  const prod = {
    ...base,
    NODE_ENV: 'production',
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString('base64'),
  };
  it('must be set deliberately in production (0 or missing would make every user share one IP)', () => {
    expect(() => loadEnv(prod)).toThrow(/TRUST_PROXY_HOPS: must be set explicitly/);
    expect(() => loadEnv({ ...prod, TRUST_PROXY_HOPS: '0' })).toThrow(
      /TRUST_PROXY_HOPS: 0 is invalid/,
    );
    expect(loadEnv({ ...prod, TRUST_PROXY_HOPS: '2' }).trustProxyHops).toBe(2);
  });
  it('defaults to 0 outside production', () => {
    expect(
      loadEnv({ ...base, NODE_ENV: 'development', WEB_ORIGINS: 'http://localhost:3000' })
        .trustProxyHops,
    ).toBe(0);
  });
});

describe('enquiry email configuration', () => {
  const smtp = {
    SMTP_HOST: 'smtp.example.invalid',
    SMTP_USER: 'u@example.invalid',
    SMTP_PASSWORD: 'p',
  };

  it('is optional: without SMTP the form reports "unavailable" instead of failing boot', () => {
    const env = loadEnv(valid);
    expect(env.smtp).toBeNull();
    expect(env.enquiryTo).toBe('info@aurisnexus.co.za');
    expect(env.enquiryRateLimitPerHour).toBe(5);
  });

  it('requires host, user and password together, without echoing the password', () => {
    expect(() => loadEnv({ ...valid, SMTP_HOST: 'smtp.example.invalid' })).toThrow(/SMTP_\*/);
    try {
      loadEnv({ ...valid, SMTP_PASSWORD: 'TOPSECRETPASSWORD' });
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as Error).message).not.toContain('TOPSECRETPASSWORD');
    }
  });

  it('uses implicit TLS on 465 by default, defaults the sender to the SMTP user, and fixes the recipient', () => {
    const env = loadEnv({ ...valid, ...smtp });
    expect(env.smtp).toMatchObject({ port: 465, secure: true, from: 'u@example.invalid' });
    const starttls = loadEnv({ ...valid, ...smtp, SMTP_PORT: '587' });
    expect(starttls.smtp).toMatchObject({ port: 587, secure: false });
    expect(loadEnv({ ...valid, ...smtp, ENQUIRY_TO: 'sales@example.invalid' }).enquiryTo).toBe(
      'sales@example.invalid',
    );
    expect(() => loadEnv({ ...valid, ENQUIRY_TO: 'not-an-email' })).toThrow(EnvValidationError);
  });
});

describe('MFA key rotation settings', () => {
  const k1 = Buffer.alloc(32, 5).toString('base64');
  const k0 = Buffer.alloc(32, 6).toString('base64');
  const base = { ...valid, NODE_ENV: 'test', MFA_ENCRYPTION_KEY: k1 };
  it('defaults the key id and accepts previous keys', () => {
    const env = loadEnv({ ...base, MFA_KEY_ID: 'k2', MFA_PREVIOUS_KEYS: `k1:${k0}` });
    expect(env.mfaKeyId).toBe('k2');
    expect(env.mfaPreviousKeys).toHaveLength(1);
    expect(loadEnv(base).mfaKeyId).toBe('k1');
  });
  it.each([
    ['malformed entry', 'nonsense'],
    ['short key', 'old:AAAA'],
    ['id equal to the current id', `k1:${k0}`],
  ])('rejects %s', (_n, v) => {
    expect(() => loadEnv({ ...base, MFA_PREVIOUS_KEYS: v })).toThrow(/MFA_PREVIOUS_KEYS/);
  });
});
