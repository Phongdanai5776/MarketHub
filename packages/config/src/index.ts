// Public configuration shared by the storefront, API and workers.
export const marketplace = {
  name: "MarketHub",
  logo: null as string | null,
  companyName: "MarketHub",
  supportEmail: null as string | null,
  // CSS variables consumed by the storefront theme.
  colors: {
    "--nav": "#16243a",
    "--nav-2": "#233653",
    "--nav-3": "#324967",
    "--brand": "#65e4c3",
    "--primary": "#65e4c3",
    "--cta": "#65e4c3",
    "--cta-hover": "#44c8a5",
    "--buy": "#ffcb77",
    "--buy-hover": "#f5af4d",
  },
} as const;

export const currencies = {
  THB: { minorUnitDigits: 2 },
} as const;

export const defaultCurrency = "THB";
