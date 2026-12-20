import { QrCode } from 'lucide-react';

interface GatewayLogoProps {
  providerName: string;
  size?: 'sm' | 'md' | 'lg';
}

export function GatewayLogo({ providerName, size = 'md' }: GatewayLogoProps) {
  const dim =
    size === 'sm' ? 'h-9 w-9 rounded-xl' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-11 w-11 rounded-xl';

  switch (providerName) {
    case 'razorpay':
      return (
        <span
          className={`inline-flex ${dim} shrink-0 items-center justify-center bg-[#072654] text-white shadow-xs border border-[#3395FF]/30`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
            <path d="M18.8 5L11.2 27H7l6.4-16.5L18.8 5z" fill="#3395FF" />
            <path d="M25 5l-7.2 22h-4.5l5.3-14.2L25 5z" fill="#FFFFFF" />
          </svg>
        </span>
      );
    case 'cashfree':
      return (
        <span
          className={`inline-flex ${dim} shrink-0 items-center justify-center bg-[#2B1460] text-white shadow-xs border border-[#7C3AED]/40`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
            <rect x="6" y="7" width="20" height="18" rx="4" stroke="#A78BFA" strokeWidth="2.2" />
            <path d="M11 16h10M16 11v10" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </span>
      );
    case 'phonepe':
      return (
        <span
          className={`inline-flex ${dim} shrink-0 items-center justify-center bg-[#5F259F] text-white shadow-xs border border-purple-300/30`}
          aria-hidden="true"
        >
          <span className="font-display text-lg font-extrabold tracking-tight text-white">पे</span>
        </span>
      );
    case 'payu':
      return (
        <span
          className={`inline-flex ${dim} shrink-0 items-center justify-center bg-[#0E4D2D] text-white shadow-xs border border-emerald-400/30`}
          aria-hidden="true"
        >
          <span className="text-xs font-extrabold tracking-tight text-[#A7F3D0]">PayU</span>
        </span>
      );
    case 'stripe':
      return (
        <span
          className={`inline-flex ${dim} shrink-0 items-center justify-center bg-[#635BFF] text-white shadow-xs border border-indigo-300/40`}
          aria-hidden="true"
        >
          <span className="text-base font-black tracking-tighter text-white">S</span>
        </span>
      );
    default:
      return (
        <span
          className={`inline-flex ${dim} shrink-0 items-center justify-center bg-[#1E3A5F] text-[#F6DF8F] shadow-xs border border-[#D4AF37]/45`}
          aria-hidden="true"
        >
          <QrCode className="h-5 w-5" />
        </span>
      );
  }
}
