import { useMemo, useState } from 'react';
import { Bug, Sparkles, Search, X } from 'lucide-react';
import { CHANGELOG_RELEASES, type ChangelogEntryType } from '../../data/changelog';
import { ModalSheet } from './ModalSheet';

interface ChangelogModalProps {
  open: boolean;
  onClose: () => void;
}

type FilterMode = 'all' | ChangelogEntryType;

export function ChangelogModal({ open, onClose }: ChangelogModalProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    let total = 0;
    let fixes = 0;
    let features = 0;
    for (const release of CHANGELOG_RELEASES) {
      for (const item of release.items) {
        total += 1;
        if (item.type === 'fix') fixes += 1;
        else features += 1;
      }
    }
    return { total, fixes, features };
  }, []);

  const filteredReleases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHANGELOG_RELEASES.map((release) => {
      const headerMatchesQuery =
        !q ||
        release.title.toLowerCase().includes(q) ||
        release.date.includes(q) ||
        (release.commits?.some((c) => c.toLowerCase().includes(q)) ?? false);

      const typeMatching = release.items.filter(
        (item) => filter === 'all' || item.type === filter
      );
      if (!q) return { ...release, items: typeMatching };

      const directItemMatches = typeMatching.filter((item) =>
        item.text.toLowerCase().includes(q)
      );
      const items =
        directItemMatches.length > 0
          ? directItemMatches
          : headerMatchesQuery
            ? typeMatching
            : [];

      return { ...release, items };
    }).filter((release) => release.items.length > 0);
  }, [filter, query]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Changelog & Bug Fixes"
      maxWidthClass="md:max-w-2xl"
      zIndexClass="z-[70]"
    >
      <div className="space-y-4">
        {/* Sticky filter & search toolbar */}
        <div className="sticky -top-5 -mx-5 px-5 pt-3 pb-3.5 bg-[#14121B]/95 backdrop-blur-sm border-b border-[#C8A253]/15 z-10 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All', count: counts.total },
                { id: 'fix', label: 'Bug Fixes', count: counts.fixes },
                { id: 'feature', label: 'Features & Rules', count: counts.features },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={[
                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 inline-flex items-center gap-1.5',
                    active
                      ? 'bg-[#C8A253] text-[#0E0D12]'
                      : 'bg-[#181620] text-[#ABA293] border border-[#C8A253]/20 hover:text-[#F2EAD8] hover:border-[#C8A253]/45',
                  ].join(' ')}
                >
                  <span>{tab.label}</span>
                  <span
                    className={[
                      'px-1.5 py-0.2 rounded-full text-[10px]',
                      active ? 'bg-[#0E0D12]/20 text-[#0E0D12]' : 'bg-[#0E0D12] text-[#ABA293]',
                    ].join(' ')}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#ABA293] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search fixes, roles, or jinxes..."
              className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 pl-9 pr-9 py-2 text-xs sm:text-sm text-[#F2EAD8] placeholder:text-[#ABA293]/60 focus:outline-none focus:border-[#C8A253]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#ABA293] hover:text-[#F2EAD8]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable timeline of releases */}
        {filteredReleases.length === 0 ? (
          <div className="rounded-2xl border border-[#C8A253]/20 bg-[#181620]/60 p-6 text-center space-y-2">
            <p className="text-sm text-[#F2EAD8] font-medium">
              No changelog entries match your filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#221F2D] border border-[#C8A253]/30 text-xs text-[#C8A253] hover:border-[#C8A253]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredReleases.map((release) => (
              <section
                key={release.id}
                className="rounded-2xl border border-[#C8A253]/20 bg-[#181620]/80 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="font-display text-base font-semibold text-[#F2EAD8]">
                      {release.title}
                    </h3>
                    <p className="text-xs text-[#ABA293]">{release.summary}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-[#0E0D12] border border-[#C8A253]/25 text-[11px] font-mono text-[#C8A253]">
                      {release.date}
                    </span>
                    {release.commits && release.commits.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-[#0E0D12] border border-[#C8A253]/15 text-[11px] font-mono text-[#ABA293]">
                        {release.commits[0]}
                      </span>
                    )}
                  </div>
                </div>

                <ul className="space-y-2">
                  {release.items.map((item, idx) => (
                    <li
                      key={`${release.id}-${idx}`}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-[#E5DEC9] leading-relaxed"
                    >
                      {item.type === 'fix' ? (
                        <span className="mt-0.5 shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#2A1118] border border-[#E02847]/40 text-[10px] font-semibold uppercase tracking-wide text-[#F47B8E]">
                          <Bug className="w-3 h-3" />
                          Fix
                        </span>
                      ) : (
                        <span className="mt-0.5 shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#1D1B2A] border border-[#C8A253]/40 text-[10px] font-semibold uppercase tracking-wide text-[#E4C276]">
                          <Sparkles className="w-3 h-3" />
                          New
                        </span>
                      )}
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
