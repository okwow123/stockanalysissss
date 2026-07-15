'use client';

import { useTransition } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useLocale } from 'next-intl';
import { locales, localeLabels, type Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';

export function LanguageSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useLocale() as Locale;
  const [isPending, startTransition] = useTransition();

  function switchTo(next: Locale) {
    if (next === current) return;
    // Replace /<current>/... with /<next>/... while keeping the rest of the path.
    const segments = pathname.split('/').filter(Boolean);
    if ((locales as readonly string[]).includes(segments[0])) {
      segments[0] = next;
    } else {
      segments.unshift(next);
    }
    const newPath = `/${segments.join('/')}`;
    startTransition(() => router.replace(newPath));
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-md border bg-background p-1 text-sm"
      role="group"
      aria-label="Language switcher"
    >
      {locales.map((loc) => {
        const active = loc === current;
        return (
          <button
            key={loc}
            type="button"
            onClick={() => switchTo(loc)}
            disabled={isPending}
            aria-pressed={active}
            className={cn(
              'rounded px-2.5 py-1 transition-colors',
              active
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
              isPending && 'opacity-60',
            )}
          >
            {localeLabels[loc]}
          </button>
        );
      })}
    </div>
  );
}
