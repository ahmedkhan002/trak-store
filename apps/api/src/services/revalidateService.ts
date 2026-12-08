import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export async function revalidateStorefront(options: {
  tags?: string[];
  paths?: string[];
}): Promise<void> {
  if (process.env.VITEST) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${env.storefrontInternalUrl}/api/revalidate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-revalidate-secret': env.revalidateSecret,
      },
      body: JSON.stringify({
        tags: options.tags ?? [],
        paths: options.paths ?? [],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      logger.warn('Storefront revalidation returned non-OK status', {
        status: res.status,
      });
    }
  } catch {
    // Storefront may not be started during isolated API runs
  } finally {
    clearTimeout(timer);
  }
}
