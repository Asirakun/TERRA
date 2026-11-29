type Environment = Record<string, string | undefined>;

function legacyKeyRole(key: string): string | null {
  const payload = key.split('.')[1];
  if (!payload) return null;
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(normalized)).role ?? null;
  } catch { return null; }
}

/** Build-time checks. Never return, interpolate, or log a credential. */
export function buildConfiguration(environment: Environment) {
  const publicKey = environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const legacyKey = environment.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const url = environment.NEXT_PUBLIC_SUPABASE_URL?.trim();
  for (const key of [publicKey, legacyKey]) {
    if (!key) continue;
    if (key.startsWith('sb_secret_') || legacyKeyRole(key) === 'service_role') {
      throw new Error('Server secret detected in a NEXT_PUBLIC_SUPABASE variable. Remove it and rotate any secret exposed by an earlier build. Use a publishable key or legacy anon key.');
    }
    if (!key.startsWith('sb_publishable_') && legacyKeyRole(key) !== 'anon') {
      throw new Error('NEXT_PUBLIC_SUPABASE key must be a publishable key or a legacy JWT with role anon.');
    }
  }
  const keyPresent = Boolean(publicKey || legacyKey);
  if (Boolean(url) !== keyPresent) throw new Error('Configure both NEXT_PUBLIC_SUPABASE_URL and a public Supabase key, or leave both empty for the local demo.');
  if (url) {
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new Error('NEXT_PUBLIC_SUPABASE_URL must be a valid HTTP(S) origin.'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error('NEXT_PUBLIC_SUPABASE_URL must contain only the HTTP(S) project origin.');
  }
  const siteUrl = [environment.NEXT_PUBLIC_SITE_URL, environment.DEPLOY_PRIME_URL, environment.URL].map(value => value?.trim()).find(Boolean) ?? 'http://127.0.0.1:3000';
  let parsedSite: URL;
  try { parsedSite = new URL(siteUrl); } catch { throw new Error('Site URL must be a valid HTTP(S) origin.'); }
  if (!['http:', 'https:'].includes(parsedSite.protocol) || parsedSite.username || parsedSite.password || parsedSite.search || parsedSite.hash || parsedSite.pathname !== '/') throw new Error('Site URL must contain only the HTTP(S) origin.');
  return { cloudConfigured: keyPresent, siteUrl: parsedSite.origin };
}
