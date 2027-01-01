import {
  AlarmClock, ArrowDownUp, ArrowRightLeft, BadgeDollarSign, BadgePercent, Bike,
  BookOpen, Bot, BriefcaseBusiness, Building2, Calculator, CalendarClock,
  CalendarDays, Camera, CarFront, Cctv, ChartNoAxesCombined, ChartPie,
  ChartSpline, ClipboardCheck, Clock, Cloud, CloudCheck, CloudCog,
  CloudDrizzle, CloudOff, CloudRain, CloudRainWind, CloudSun, Coins,
  Columns3, Contact, ContactRound, Copy, CreditCard, Currency,
  Database, Droplets, Ellipsis, FileChartColumn, FileCheck, FileCheck2,
  FileClock, FileInput, FileMinus, FileOutput, FileSpreadsheet, Files,
  FlaskConical, FolderOpen, Footprints, FormInput, Funnel, Hammer,
  HardHat, HeartOff, HeartPlus, House, KeyRound, Landmark, LayoutGrid,
  Leaf, ListCheck, ListChecks, ListOrdered, LogIn, LogOut,
  Mail, Map, MapPin, Megaphone, MessagesSquare, NotebookPen, NotebookText,
  OctagonAlert, Package, PackageCheck, PenLine, Percent, Pill,
  Radio, Receipt, ReceiptText, Repeat, Route, Ruler,
  Scale, Scale3D, Search, SearchCheck, Send, Settings,
  Share2, Sheet, ShieldAlert, ShieldCheck, ShoppingBag, Smartphone,
  Snowflake, Sprout, Stethoscope, Store, Sun, Syringe,
  Tag, Tags, TestTubeDiagonal, Tractor, TreePalm, TrendingDown,
  TriangleAlert, Truck, Users, UsersRound, Wallet, WalletCards,
  Waves, WavesArrowUp, Wheat, Wind,
  type LucideProps,
} from "lucide-react";

function Barn(props: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="m2 11 3-6 7-3 7 3 3 6M4 10v11h16V10M8 21v-9h8v9m-8-9 8 9m0-9-8 9M11 7h2" />
    </svg>
  );
}

function Cow(props: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M7 6 5 3m12 3 2-3M6 7 2 6q0 5 4 5m12-4 4-1q0 5-4 5M7 16 6 9q0-4 6-4t6 4l-1 7" />
      <rect x="5.5" y="14" width="13" height="7" rx="3.5" />
      <path d="M9 10v1m6-1v1m-5 6.5h.01m4 0h.01" />
    </svg>
  );
}

// Named imports keep the rest of the icon catalogue out of the client bundle.
const icons = {
  "home": House,
  "chat": MessagesSquare,
  "accounting": BookOpen,
  "banking": Landmark,
  "sales": FileOutput,
  "receipt": ReceiptText,
  "awaiting": FileClock,
  "credit-note": FileMinus,
  "price": Tag,
  "checklist": ListChecks,
  "calendar": CalendarDays,
  "repeat": Repeat,
  "fees": Percent,
  "mail": Mail,
  "signing": PenLine,
  "coins": Coins,
  "wallet": Wallet,
  "crm": Contact,
  "marketing": Megaphone,
  "team": Users,
  "inventory": Package,
  "jobs": BriefcaseBusiness,
  "documents": FolderOpen,
  "location": MapPin,
  "reports": FileChartColumn,
  "analytics": ChartNoAxesCombined,
  "pipeline": Columns3,
  "tax": Calculator,
  "purchases": ShoppingBag,
  "approval": ClipboardCheck,
  "funnel": Funnel,
  "scales": Scale,
  "clock": Clock,
  "inspect": SearchCheck,
  "settings": Settings,
  "currency": Currency,
  "form": FormInput,
  "payroll": BadgeDollarSign,
  "leave": TreePalm,
  "vehicle": CarFront,
  "tax-code": BadgePercent,
  "flask": FlaskConical,
  "tagged-receipt": Receipt,
  "rd-claim": FileCheck,
  "shop": Store,
  "reassign": ArrowRightLeft,
  "duplicates": Copy,
  "ai": Bot,
  "key": KeyRound,
  "database": Database,
  "search": Search,
  "assets": Building2,
  "depreciation": TrendingDown,
  "equity": ChartPie,
  "cashflow": ArrowDownUp,
  "forecast": ChartSpline,
  "bankrec": ListCheck,
  "budget": WalletCards,
  "transactions": ListOrdered,
  "trial": Scale3D,
  "journals": NotebookPen,
  "statements": Files,
  "overdue": AlarmClock,
  "payables": FileInput,
  "transfer": Send,
  "card": CreditCard,
  "phone": Smartphone,
  "offline": CloudOff,
  "photo": Camera,
  "tax-return": FileCheck2,
  "synced": CloudCheck,
  "sync-pending": CloudCog,
  "apps": LayoutGrid,
  "csv": FileSpreadsheet,
  "spreadsheet": Sheet,
  "social": Share2,
  "camera": Cctv,
  "maps": Map,
  "safety": ShieldCheck,
  "sensors": Radio,
  "workshop": Hammer,
  "contacts": ContactRound,
  "farm": Barn,
  "livestock": Cow,
  "effluent": Waves,
  "quad": Bike,
  "weather": CloudSun,
  "farm-walk": Footprints,
  "mob-in": LogIn,
  "mob-out": LogOut,
  "cover-reading": Ruler,
  "feed": Wheat,
  "rain-gauge": CloudDrizzle,
  "move-mob": Route,
  "births": HeartPlus,
  "deaths": HeartOff,
  "treatment": Syringe,
  "hazard": TriangleAlert,
  "near-miss": ShieldAlert,
  "incident": OctagonAlert,
  "irrigation": Droplets,
  "pond-level": WavesArrowUp,
  "log": NotebookText,
  "more": Ellipsis,
  "pasture": Sprout,
  "fertiliser": Leaf,
  "rainfall": CloudRain,
  "soil-test": TestTubeDiagonal,
  "tractor": Tractor,
  "medicines": Pill,
  "animal-tag": Tags,
  "stock-truck": Truck,
  "vet": Stethoscope,
  "delivery": PackageCheck,
  "contractor": HardHat,
  "meeting": UsersRound,
  "deadline": CalendarClock,
  "sun": Sun,
  "cloud": Cloud,
  "rain": CloudRainWind,
  "wind": Wind,
  "frost": Snowflake,
} as const;

export type IconName = keyof typeof icons;

// Illustrated business/accounting PNG icons in public/illustrations/icons/<name>.png.
// Farm icons keep their inline vectors below.
export const ILLUSTRATED_BUSINESS_ICONS: ReadonlySet<IconName> = new Set<IconName>([
  "home", "chat", "accounting", "banking", "sales", "purchases", "payroll", "reports", "settings",
  "receipt", "awaiting", "credit-note", "price", "fees", "overdue", "payables", "coins", "wallet",
  "assets", "depreciation", "equity", "cashflow", "forecast", "bankrec", "budget", "transactions", "trial",
  "journals", "statements", "transfer", "tax", "tax-return", "tax-code", "scales", "approval", "inspect",
  "flask", "tagged-receipt", "rd-claim", "leave", "signing", "form", "documents", "checklist", "calendar",
  "crm", "contacts", "team", "pipeline", "mail", "phone", "social", "reassign", "duplicates", "marketing",
  "inventory", "jobs", "workshop", "shop", "vehicle", "location", "maps", "safety", "clock",
  "analytics", "funnel", "ai", "database", "csv", "spreadsheet", "search", "apps", "key",
  "card", "currency", "repeat", "synced", "sync-pending", "offline", "photo", "camera", "sensors",
]);

export function AppIcon({ name, size = 28 }: { name: IconName; size?: number }) {
  if (ILLUSTRATED_BUSINESS_ICONS.has(name)) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        data-app-icon={name}
        src={`/illustrations/icons/${name}.png`}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        decoding="async"
        style={{ width: size, height: size, objectFit: "contain", flex: "0 0 auto", display: "block" }}
      />
    );
  }
  const Icon = icons[name];
  const pixels = size <= 28 ? Math.min(size, 19) : Math.round(size * 0.7);
  return (
    <Icon data-app-icon={name} aria-hidden="true" focusable="false"
      width={pixels} height={pixels} strokeWidth={pixels <= 20 ? 1.85 : 1.65} />
  );
}
