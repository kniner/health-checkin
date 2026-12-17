// Line icons from the mockups. All are decorative (aria-hidden); the text next to
// them carries the meaning.

import type { JSX } from 'preact';

interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

function Icon({ size = 24, color = 'currentColor', strokeWidth = 2.2, children }: IconProps & { children: JSX.Element | JSX.Element[] }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      stroke-width={strokeWidth}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const ChevronLeft = (p: IconProps) => <Icon size={20} strokeWidth={2.5} {...p}><path d="M15 18l-6-6 6-6" /></Icon>;
export const ChevronRight = (p: IconProps) => <Icon size={20} strokeWidth={2.5} {...p}><path d="M9 18l6-6-6-6" /></Icon>;
export const ChevronUp = (p: IconProps) => <Icon size={22} strokeWidth={2.5} {...p}><path d="M6 15l6-6 6 6" /></Icon>;
export const ChevronDown = (p: IconProps) => <Icon size={22} strokeWidth={2.5} {...p}><path d="M6 9l6 6 6-6" /></Icon>;

export const HeartPulse = (p: IconProps) => (
  <Icon size={30} {...p}>
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />
    <path d="M3.5 12h4l2-3 3 6 2-3h6" />
  </Icon>
);
export const Plus = (p: IconProps) => <Icon size={30} {...p}><path d="M12 5v14" /><path d="M5 12h14" /></Icon>;
export const Fork = (p: IconProps) => (
  <Icon size={30} {...p}>
    <path d="M7 3v8a2 2 0 0 0 2 2v8" /><path d="M5 3v6" /><path d="M9 3v6" /><path d="M17 21V3c-2.2 0-4 2.5-4 6v4h4" />
  </Icon>
);
export const Pulse = (p: IconProps) => <Icon size={30} {...p}><path d="M3 12h4l3-8 4 16 3-8h4" /></Icon>;
export const Drop = (p: IconProps) => <Icon size={28} {...p}><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></Icon>;
export const Trash = (p: IconProps) => (
  <Icon size={22} {...p}>
    <path d="M4 7h16" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" />
  </Icon>
);
export const Check = (p: IconProps) => <Icon size={18} strokeWidth={3.5} {...p}><path d="M5 12l5 5 9-10" /></Icon>;
export const Alert = (p: IconProps) => (
  <Icon size={20} {...p}>
    <circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5" /><path d="M12 16.5v.01" />
  </Icon>
);
export const Calendar = (p: IconProps) => (
  <Icon size={20} {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Icon>
);

export function Envelope(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </Icon>
  );
}

export function Download(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M12 4v11" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 20h14" />
    </Icon>
  );
}
