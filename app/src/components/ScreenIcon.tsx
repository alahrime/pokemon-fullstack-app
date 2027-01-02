import type { ReactNode } from 'react';
import type { Screen } from '../state/AppState';

/**
 * The navigation's icons: one per screen, and the few the bars themselves need.
 *
 * These were text symbols (◈ ⚔ ⌁ ▤), which each font draws at its own size and
 * weight, so no two sat level. Drawn on the same 24x24 grid and 1.75 stroke as
 * `Icons.tsx`, in `currentColor`.
 */
const PATHS: Partial<Record<Screen, ReactNode>> & Record<'menu' | 'search' | 'close', ReactNode> = {
  report: (
    <>
      <path d="M6 3.5h8.5L19 8v12.5H6Z" />
      <path d="M14 3.5V8.5h5" />
      <path d="M9.5 17v-2.5M12.5 17v-5M15.5 17v-3.5" />
    </>
  ),
  battle: (
    <>
      <path d="M4 4h3l11 11M20 4h-3L6 15" />
      <path d="m4.5 13.5 6 6M19.5 13.5l-6 6" />
      <path d="M7 17l-3 3M17 17l3 3" />
    </>
  ),
  moves: <path d="M13.5 2.5 5 13.5h6l-1 8 9-11.5h-6.2Z" />,
  rankings: <path d="M3.5 20.5h17M5 20.5v-7h4.5v7M9.5 20.5v-15h5v15M14.5 20.5v-10H19v10" />,
  cpiv: (
    <>
      <path d="M4 8.5h15M15.5 5 19 8.5 15.5 12" />
      <path d="M20 15.5H5M8.5 12 5 15.5 8.5 19" />
    </>
  ),
  gbl: (
    <>
      <circle cx="12" cy="6.5" r="3.5" />
      <circle cx="6.5" cy="16.5" r="3.5" />
      <circle cx="17.5" cy="16.5" r="3.5" />
    </>
  ),
  show6: (
    <>
      <rect x="3.5" y="4.5" width="4.5" height="6" rx="1" />
      <rect x="9.75" y="4.5" width="4.5" height="6" rx="1" />
      <rect x="16" y="4.5" width="4.5" height="6" rx="1" />
      <rect x="3.5" y="13.5" width="4.5" height="6" rx="1" />
      <rect x="9.75" y="13.5" width="4.5" height="6" rx="1" />
      <rect x="16" y="13.5" width="4.5" height="6" rx="1" />
    </>
  ),
  cores: (
    <>
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="15" cy="12" r="5.5" />
    </>
  ),
  formats: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  matchmaking: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
    </>
  ),
  friends: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6" />
      <path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.5c2.3.8 3.7 2.6 4 5.5" />
    </>
  ),
  chat: (
    <>
      <path d="M4 4.5h16v11.5h-9L6.5 20v-4H4Z" />
      <path d="M8 8.8h8M8 12h5" />
    </>
  ),
  tournaments: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4a3 3 0 0 0 3.3 4.5M17 6h3a3 3 0 0 1-3.3 4.5" />
      <path d="M12 14v4M8 20.5h8" />
    </>
  ),
  records: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.7-6.2L3.5 8.3" />
      <path d="M3.5 3.8v4.5H8M12 7.5V12l3.2 2" />
    </>
  ),
  tracker: <path d="M3.5 3.5v17h17M7 15.5l4-4.5 3 2.5 5.5-7M15.8 6.5h3.7v3.7" />,
  account: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20.5c.6-4.3 3.8-6.5 8-6.5s7.4 2.2 8 6.5" />
    </>
  ),
  menu: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  close: <path d="m5.5 5.5 13 13M18.5 5.5l-13 13" />,
};

export type NavIconId = keyof typeof PATHS;

export function ScreenIcon({ id, size = 20 }: { id: NavIconId; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable={false}
      className="nav-icon"
    >
      {PATHS[id]}
    </svg>
  );
}
