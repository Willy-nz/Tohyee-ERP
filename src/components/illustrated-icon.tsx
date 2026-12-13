"use client";

import { createContext, useContext } from "react";
import { BusinessIcon, businessMark } from "./business-icon";
import Image from "next/image";
import styles from "./illustrated-icon.module.css";

// Original artwork from public/illustrations/icons. Inline SVG needs no separate
// network request, so icons remain with an already-cached offline page.
const artwork = {
  "banking": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="m8 22 24-14 24 14Z"/><path d="M12 27v20m13-20v20m14-20v20m13-20v20"/><path fill="#A8D8BF" d="M8 48h48v8H8Z"/><circle cx="32" cy="17" r="3" fill="#FFFDF7"/></g>),
  "sales": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M12 10h25l9 9v35H12Z"/><path fill="#B9D9EE" d="M37 10v10h9"/><path d="M19 27h18m-18 8h12m-12 8h8"/><path fill="#A8D8BF" d="M36 37h10V27l12 15-12 15V47H36Z"/></g>),
  "purchases": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#F3D48B" d="M15 23h34l5 32H10Z"/><path d="M23 26V16a9 9 0 0 1 18 0v10"/><path fill="#FFFDF7" d="m24 38 5 5 11-12"/></g>),
  "inventory": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#F3D48B" d="m9 20 23-11 23 11v28L32 59 9 48Z"/><path fill="#A8D8BF" d="m9 20 23 11 23-11-23-11Z"/><path d="M32 31v28M20 15l24 11v12M15 39l9 4"/></g>),
  "settings": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M27.4 13L27.7 6.4A26 26 0 0 1 36.3 6.4L36.6 13A19.5 19.5 0 0 1 42.2 15.4L47.1 10.8A26 26 0 0 1 53.2 16.9L48.6 21.8A19.5 19.5 0 0 1 51 27.4L57.6 27.7A26 26 0 0 1 57.6 36.3L51 36.6A19.5 19.5 0 0 1 48.6 42.2L53.2 47.1A26 26 0 0 1 47.1 53.2L42.2 48.6A19.5 19.5 0 0 1 36.6 51L36.3 57.6A26 26 0 0 1 27.7 57.6L27.4 51A19.5 19.5 0 0 1 21.8 48.6L16.9 53.2A26 26 0 0 1 10.8 47.1L15.4 42.2A19.5 19.5 0 0 1 13 36.6L6.4 36.3A26 26 0 0 1 6.4 27.7L13 27.4A19.5 19.5 0 0 1 15.4 21.8L10.8 16.9A26 26 0 0 1 16.9 10.8L21.8 15.4A19.5 19.5 0 0 1 27.4 13Z"/><circle cx="32" cy="32" r="8" fill="#FFFDF7"/></g>),
  "shop": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M14 30h36v24H14Z"/><rect x="19" y="36" width="11" height="10" rx="2" fill="#A8D8BF"/><path fill="#B9D9EE" d="M36 54V37h9v17"/><path fill="#F3D48B" d="M16 10h32l6 16q0 5-5.5 5t-5.5-5q0 5-5.5 5t-5.5-5q0 5-5.5 5t-5.5-5q0 5-5.5 5t-5.5-5Z"/><path d="M27 10l-2 16m12-16 2 16M10 54h44"/></g>),
  "team": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="42" cy="21" r="7" fill="#B9D9EE"/><path fill="#B9D9EE" d="M29 45v-2q0-11 13-11t13 11v2Z"/><circle cx="24" cy="27" r="8" fill="#FFFDF7"/><path fill="#A8D8BF" d="M9 54v-3q0-13 15-13t15 13v3Z"/></g>),
  "card": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="15" width="48" height="34" rx="5" fill="#B9D9EE"/><path fill="#A8D8BF" d="M8 23h48v8H8Z"/><rect x="14" y="36" width="10" height="7" rx="2" fill="#F3D48B"/><path d="M32 41h17"/></g>),
  "phone": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="18" y="6" width="28" height="52" rx="6" fill="#B9D9EE"/><path fill="#FFFDF7" d="M22 14h20v32H22Z"/><path d="M29 52h6"/><path d="M32 20v14m-6-6 6 6 6-6"/><path fill="#A8D8BF" d="M26 39h12v3H26Z"/></g>),
  "key": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#F3D48B" d="M28 28h28v8h-5v8h-7v-8h-4v5h-7v-5h-5Z"/><circle cx="20" cy="32" r="12" fill="#F3D48B"/><circle cx="16" cy="32" r="4" fill="#FFFDF7"/></g>),
  "reassign": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#A8D8BF" d="M10 17h28v-7l16 13-16 13v-7H10Z"/><path fill="#B9D9EE" d="M54 41H26v-7L10 47l16 13v-7h28Z"/></g>),
  "duplicates": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="19" y="9" width="36" height="30" rx="4" fill="#B9D9EE"/><rect x="9" y="22" width="36" height="32" rx="4" fill="#FFFDF7"/><circle cx="19" cy="34" r="4" fill="#A8D8BF"/><path d="M27 33h12M17 45h22"/></g>),
  "form": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="12" y="8" width="40" height="48" rx="5" fill="#FFFDF7"/><path d="M19 16h14"/><rect x="19" y="22" width="26" height="8" rx="2" fill="#B9D9EE"/><rect x="19" y="35" width="26" height="8" rx="2" fill="#A8D8BF"/><path d="M19 49h18"/></g>),
  "pipeline": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#A8D8BF" d="M4 18h13l9 14-9 14H4l9-14Z"/><path fill="#B9D9EE" d="M21 18h13l9 14-9 14H21l9-14Z"/><path fill="#F3D48B" d="M38 18h13l9 14-9 14H38l9-14Z"/></g>),
  "funnel": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M10 12h44L37 34v16l-10 6V34Z"/><path fill="#F3D48B" d="M10 12h44l-7 8H17Z"/><path d="M27 42h10"/></g>),
  "reports": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="12" y="8" width="40" height="48" rx="4" fill="#FFFDF7"/><path d="M20 17h23M20 23h13"/><path fill="#A8D8BF" d="M20 47V36h6v11Z"/><path fill="#B9D9EE" d="M31 47V30h6v17Z"/><path fill="#F3D48B" d="M42 47V25h5v22Z"/></g>),
  "chat": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M8 12h30q5 0 5 5v15q0 5-5 5H20l-9 8v-8H8q-5 0-5-5V17q0-5 5-5Z"/><path fill="#A8D8BF" d="M47 24h9q5 0 5 5v13q0 5-5 5h-2v7l-8-7H33q-5 0-5-5v-5h10q9 0 9-9Z"/><path d="M12 22h20M12 28h13"/></g>),
  "mail": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="16" width="48" height="35" rx="5" fill="#FFFDF7"/><path fill="#B9D9EE" d="m9 18 23 19 23-19"/><path d="m9 49 16-16m30 16L39 33"/></g>),
  "ai": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M11 14h33q7 0 7 7v23H25L12 54V21Z"/><path fill="#F3D48B" d="m42 7 4 9 9 4-9 4-4 9-4-9-9-4 9-4Z"/><path d="M20 31h10m-10 7h19"/></g>),
  "accounting": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M10 12h17q5 0 5 5 0-5 5-5h17v39H37q-5 0-5 4-1-4-5-4H10Z"/><path fill="#A8D8BF" d="M10 12h17q5 0 5 5v38q-1-4-5-4H10Z"/><path d="M32 18v31M17 23h8m-8 8h8m-8 8h8m14-16h8m-8 8h8m-8 8h5"/></g>),
  "analytics": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M10 10v43h45"/><rect x="17" y="33" width="8" height="14" rx="2" fill="#B9D9EE"/><rect x="30" y="25" width="8" height="22" rx="2" fill="#A8D8BF"/><rect x="43" y="16" width="8" height="31" rx="2" fill="#F3D48B"/><path d="m17 25 13-10 10 2 12-9m-7 0h7v7"/></g>),
  "calendar": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="10" y="14" width="44" height="40" rx="5" fill="#FFFDF7"/><path fill="#B9D9EE" d="M15 14h34q5 0 5 5v7H10v-7q0-5 5-5Z"/><path d="M21 9v10M43 9v10M19 35h5m8 0h5m-18 9h5"/><path d="m34 44 5 5 10-12"/></g>),
  "camera": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="m10 16 32-5 10 18-32 9Z"/><path fill="#FFFDF7" d="m42 11 10 18 6-5-9-16Z"/><path d="m23 38 3 8h15v9h13V36M41 46h8"/><circle cx="24" cy="24" r="4" fill="#A8D8BF"/></g>),
  "crm": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="16" width="38" height="37" rx="5" fill="#FFFDF7"/><circle cx="25" cy="28" r="6" fill="#B9D9EE"/><path d="M15 43q1-9 10-9t10 9M17 48h16"/><path fill="#A8D8BF" d="M38 9h17v15H45l-7 6Z"/><path d="M43 15h7"/></g>),
  "documents": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M8 18q0-4 4-4h15l6 7h19q4 0 4 4v26H8Z"/><path fill="#FFFDF7" d="M21 8h17l8 8v27H21Z"/><path d="M38 8v9h8M27 24h12m-12 7h9"/><path fill="#A8D8BF" d="M8 32h48l-5 21H12Z"/></g>),
  "effluent": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M10 20v29c0 7 31 7 31 0V20Z"/><path fill="#A8D8BF" d="M10 35q16 6 31 0v14c0 7-31 7-31 0Z"/><ellipse cx="25.5" cy="20" rx="15.5" ry="6" fill="#B9D9EE"/><path d="M41 25h10v8M16 29v3"/><path fill="#B9D9EE" d="M51 36s-7 9-7 13a7 7 0 0 0 14 0c0-4-7-13-7-13Z"/></g>),
  "farm": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#A8D8BF" d="M7 34q22-13 50 0v20H7Z"/><path fill="#FFFDF7" d="M17 31V19l12-9 12 9v12Z"/><path fill="#F3D48B" d="M25 31V21h8v10"/><path d="m14 20 15-12 15 12M7 44q18-9 31-7M21 54q13-15 36-15M40 54l17-10"/></g>),
  "jobs": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="21" width="46" height="32" rx="5" fill="#A8D8BF"/><path d="M23 21v-8h18v8"/><path fill="#FFFDF7" d="M9 26v10q23 10 46 0V26"/><rect x="28" y="34" width="8" height="9" rx="2" fill="#F3D48B"/></g>),
  "livestock": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M19 19 10 13l-3 7 11 8M45 19l9-6 3 7-11 8"/><path fill="#FFFDF7" d="M18 22q-1-9 14-9t14 9l-3 22H21Z"/><path fill="#A8D8BF" d="M18 22q-1-9 14-9v14q-9 4-14-5Z"/><path d="m23 14-3-6m21 6 3-6"/><rect x="18" y="37" width="28" height="17" rx="8" fill="#B9D9EE"/><path d="M25 46v1m14-1v1M25 30v1m14-1v1"/></g>),
  "location": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="32" cy="32" r="19" fill="#B9D9EE"/><circle cx="32" cy="32" r="8" fill="#FFFDF7"/><path d="M32 6v11m0 30v11M6 32h11m30 0h11"/></g>),
  "maps": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="m8 18 16-5 16 5 16-5v37l-16 5-16-5-16 5Z"/><path fill="#A8D8BF" d="m24 13 16 5v37l-16-5Z"/><path d="M24 14v35M40 19v35"/><path fill="#B9D9EE" d="M32 8a10 10 0 0 1 10 10c0 8-10 17-10 17S22 26 22 18A10 10 0 0 1 32 8Z"/><circle cx="32" cy="18" r="3" fill="#FFFDF7"/></g>),
  "offline": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M18 45a11 11 0 0 1-1-22 16 16 0 0 1 29-2 12 12 0 0 1 1 24Z"/><path d="m10 9 44 46"/></g>),
  "payroll": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M14 8h29l8 8v39l-6-3-6 3-7-3-6 3-6-3-6 3Z"/><path fill="#B9D9EE" d="M43 8v10h8"/><circle cx="26" cy="24" r="5" fill="#A8D8BF"/><path d="M19 36q0-7 7-7t7 7M39 28h5m-5 7h5M21 44h22"/></g>),
  "photo": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M10 20h12l4-7h12l4 7h12v32H10Z"/><circle cx="32" cy="36" r="11" fill="#B9D9EE"/><circle cx="32" cy="36" r="5" fill="#A8D8BF"/><path d="M46 26h3"/></g>),
  "safety": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#A8D8BF" d="M32 8q10 7 22 8v16q0 15-22 25Q10 47 10 32V16q12-1 22-8Z"/><path fill="#FFFDF7" d="m22 31 7 7 14-15 4 4-18 19-11-11Z"/></g>),
  "sensors": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="24" y="22" width="16" height="33" rx="7" fill="#FFFDF7"/><circle cx="32" cy="43" r="4" fill="#A8D8BF"/><path d="M32 29v5M19 32a18 18 0 0 1 0-21m26 21a18 18 0 0 0 0-21M13 37a27 27 0 0 1 0-31m38 31a27 27 0 0 0 0-31"/></g>),
  "sync-pending": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M18 45a11 11 0 0 1-1-22 16 16 0 0 1 29-2 12 12 0 0 1 1 24Z"/><circle cx="43" cy="44" r="13" fill="#F3D48B"/><path d="M43 36v9h6"/></g>),
  "synced": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M18 45a11 11 0 0 1-1-22 16 16 0 0 1 29-2 12 12 0 0 1 1 24Z"/><circle cx="44" cy="44" r="13" fill="#A8D8BF"/><path d="m37 44 5 5 9-10"/></g>),
  "tax": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="15" y="8" width="34" height="48" rx="5" fill="#FFFDF7"/><rect x="21" y="15" width="22" height="10" rx="2" fill="#A8D8BF"/><path d="M22 34h3m10 0h7M22 42h3m-3 8h3M34 42h9m-9 7h9"/></g>),
  // Menu pictures for Tax, Sales, Purchases, Payroll, Reports and more.
  "tax-return": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M12 8h26l8 8v40H12Z"/><path fill="#B9D9EE" d="M38 8v9h8"/><path d="M19 24h18M19 32h14M19 40h8"/><circle cx="44" cy="45" r="12" fill="#A8D8BF"/><path d="m38 45 4 4 8-9"/></g>),
  "credit-note": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M12 8h26l8 8v40H12Z"/><path fill="#B9D9EE" d="M38 8v9h8"/><path d="M19 24h18M19 32h14M19 40h8"/><circle cx="44" cy="45" r="12" fill="#B9D9EE"/><path d="M38 45h12"/></g>),
  "awaiting": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M12 8h26l8 8v40H12Z"/><path fill="#B9D9EE" d="M38 8v9h8"/><path d="M19 24h18M19 32h14M19 40h8"/><circle cx="44" cy="45" r="12" fill="#F3D48B"/><path d="M44 38v8h6"/></g>),
  "inspect": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="34" height="44" rx="4" fill="#FFFDF7"/><path d="M15 18h20M15 26h12M15 34h8M15 42h6"/><circle cx="38" cy="36" r="11" fill="#B9D9EE"/><path d="M33 33h10M33 39h7"/><path d="m46 44 10 10" strokeWidth="6"/></g>),
  "tax-code": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#F3D48B" d="M34 8h18q4 0 4 4v22L32 58q-3 3-6 0L8 40q-3-3 0-6Z"/><circle cx="46" cy="18" r="4" fill="#FFFDF7"/><path d="M40 27 24 43"/><circle cx="26" cy="29" r="3.5" fill="#FFFDF7"/><circle cx="38" cy="41" r="3.5" fill="#FFFDF7"/></g>),
  "price": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#A8D8BF" d="M34 8h18q4 0 4 4v22L32 58q-3 3-6 0L8 40q-3-3 0-6Z"/><circle cx="46" cy="18" r="4" fill="#FFFDF7"/><path d="M24 36h14M28 44h8"/><path d="M46 14q4-10 12-6"/></g>),
  "coins": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#F3D48B" d="M8 22v26c0 8 30 8 30 0V22"/><path d="M8 31c0 8 30 8 30 0M8 40c0 8 30 8 30 0"/><ellipse cx="23" cy="22" rx="15" ry="6" fill="#FFFDF7"/><circle cx="44" cy="42" r="13" fill="#A8D8BF"/><circle cx="44" cy="42" r="6" fill="#FFFDF7"/></g>),
  "currency": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="21" cy="22" r="13" fill="#F3D48B"/><circle cx="21" cy="22" r="6"/><circle cx="43" cy="42" r="13" fill="#A8D8BF"/><circle cx="43" cy="42" r="6"/><path d="M38 9q14 0 17 14m-6-4 6 4 4-6M26 55q-14 0-17-14m6 4-6-4-4 6"/></g>),
  "quad": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 26h13m30-1h11"/><path fill="#A8D8BF" d="M5 38q1-10 11-10h9l5 5h7l4-8h8q9 0 10 13Z"/><path fill="#F3D48B" d="M21 28l3-6h11l2 6Z"/><path d="M42 25l3-10m-5 0h9"/><circle cx="15" cy="46" r="9" fill="#B9D9EE"/><circle cx="15" cy="46" r="3" fill="#FFFDF7"/><circle cx="49" cy="46" r="9" fill="#B9D9EE"/><circle cx="49" cy="46" r="3" fill="#FFFDF7"/></g>),
  "flask": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M27 8v16L12 50q-3 6 4 6h32q7 0 4-6L37 24V8Z"/><path fill="#A8D8BF" d="M17.8 40h28.4L52 50q3 6-4 6H16q-7 0-4-6Z"/><path d="M23 8h18"/><circle cx="28" cy="48" r="2.5" fill="#FFFDF7"/><circle cx="37" cy="31" r="2" fill="#B9D9EE"/></g>),
  "rd-claim": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="38" height="48" rx="4" fill="#FFFDF7"/><path d="M15 17h22M15 24h14M15 31h16M15 38h10M15 45h8"/><path fill="#A8D8BF" d="M44 28v9l-9 14q-2 5 3 5h18q5 0 3-5l-9-14v-9Z"/><path d="M41 28h12"/></g>),
  "receipt": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M14 8h36v48l-6-4-6 4-6-4-6 4-6-4-6 4Z"/><path d="M21 18h22M21 26h22M21 34h12"/><rect x="21" y="40" width="22" height="6" rx="2" fill="#A8D8BF"/></g>),
  "tagged-receipt": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M8 8h32v48l-5.3-4-5.3 4-5.4-4-5.3 4-5.3-4L8 56Z"/><path d="M14 18h20M14 26h20M14 34h10"/><path fill="#F3D48B" d="M41 34h14q3 0 3 3v16q0 3-3 3H41l-10-11Z"/><circle cx="40" cy="45" r="2.5" fill="#FFFDF7"/></g>),
  "clock": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="32" cy="35" r="22" fill="#B9D9EE"/><circle cx="32" cy="35" r="16" fill="#FFFDF7"/><path d="M32 25v10l7 5M26 8h12M32 8v5"/></g>),
  "leave": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#F3D48B" d="M8 34Q8 12 32 12t24 22q-8-6-16 0t-16 0-16 0Z"/><path fill="#A8D8BF" d="M32 12q-8 8-8 22 8-6 16 0 0-14-8-22Z"/><path d="M32 34v18q0 4-4 4t-4-4"/></g>),
  "checklist": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="12" y="10" width="40" height="46" rx="5" fill="#B9D9EE"/><rect x="17" y="16" width="30" height="35" rx="2" fill="#FFFDF7"/><rect x="24" y="6" width="16" height="8" rx="3" fill="#F3D48B"/><path d="m21 25 3 3 5-6M33 25h10m-22 10 3 3 5-6m4 3h10M33 45h10"/><rect x="21" y="42" width="6" height="6" rx="1"/></g>),
  "scales": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M32 13v39M12 18h40M12 18 6 36m6-18 6 18m34-18-6 18m6-18 6 18"/><path fill="#B9D9EE" d="M5 36h14q-1 7-7 7t-7-7Z"/><path fill="#A8D8BF" d="M45 36h14q-1 7-7 7t-7-7Z"/><path fill="#F3D48B" d="m21 56 5-6h12l5 6Z"/><circle cx="32" cy="12" r="3.5" fill="#F3D48B"/></g>),
  "approval": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="46" width="48" height="11" rx="2" fill="#FFFDF7"/><circle cx="32" cy="13" r="7" fill="#B9D9EE"/><path d="M29 20v8h6v-8"/><rect x="16" y="28" width="32" height="10" rx="3" fill="#A8D8BF"/><path fill="#F3D48B" d="M14 38h36v5H14Z"/><path d="m25 51 4 3 7-5"/></g>),
  "vehicle": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#B9D9EE" d="M6 22q0-4 4-4h30v28H6Z"/><path fill="#FFFDF7" d="M40 26h9l9 10v10H40Z"/><path fill="#B9D9EE" d="M44 30h4l5 6h-9Z"/><circle cx="18" cy="47" r="6" fill="#F3D48B"/><circle cx="48" cy="47" r="6" fill="#F3D48B"/><path d="M14 28h16"/></g>),
  "weather": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="22" cy="20" r="8" fill="#F3D48B"/><path d="M22 6v3m-13 11h3m3-10 2 2m14-2-2 2"/><path fill="#FFFDF7" d="M20 42a9 9 0 0 1 2-18 12 12 0 0 1 23 3 8 8 0 0 1 1 15Z"/><path stroke="#5B9BD5" d="m25 48-2 6m10-6-2 6m10-6-2 6"/></g>),
  "apps": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="20" height="20" rx="5" fill="#A8D8BF"/><rect x="35" y="9" width="20" height="20" rx="5" fill="#B9D9EE"/><rect x="9" y="35" width="20" height="20" rx="5" fill="#F3D48B"/><rect x="35" y="35" width="20" height="20" rx="5" fill="#FFFDF7"/><path d="M45 40v10m-5-5h10"/></g>),
  // Analytics › Connect your data: original drawings, not brand logos.
  "csv": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M14 8h25l11 11v37H14Z"/><path fill="#B9D9EE" d="M39 8v11h11"/><rect x="19" y="25" width="26" height="8" rx="2" fill="#A8D8BF"/><path d="M19 40h7m5 0h6m5 0h3M19 48h7m5 0h6m5 0h3"/><path d="M27 41.5q1 2-1 4M38 41.5q1 2-1 4"/></g>),
  "spreadsheet": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="12" width="48" height="40" rx="4" fill="#FFFDF7"/><path fill="#A8D8BF" d="M12 12h40q4 0 4 4v6H8v-6q0-4 4-4Z"/><path fill="#B9D9EE" d="M8 22h12v30h-8q-4 0-4-4Z"/><path d="M20 22v30M33 22v30M46 22v30M8 32h48M8 42h48"/></g>),
  "database": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M12 16v32c0 8 40 8 40 0V16"/><path fill="#A8D8BF" d="M12 27c0 8 40 8 40 0v10c0 8-40 8-40 0Z"/><ellipse cx="32" cy="16" rx="20" ry="7" fill="#B9D9EE"/><path d="M18 34v2m0 10v2"/></g>),
  "search": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="34" height="44" rx="4" fill="#FFFDF7"/><path d="M15 17h20M15 25h12"/><circle cx="36" cy="36" r="12" fill="#B9D9EE"/><path fill="#A8D8BF" d="M30 41v-4h3v4Zm5 0v-8h3v8Z"/><path d="m45 45 11 11" strokeWidth="6"/></g>),
  "social": (<g fill="none" stroke="#233E45" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path fill="#FFFDF7" d="M8 12h30q5 0 5 5v15q0 5-5 5H22l-9 8v-8H8Z"/><path d="M15 21h20M15 28h12"/><path fill="#A8D8BF" d="M26 37h25q5 0 5 5v9q0 3-3 3h-3v7l-8-7H26Z"/><path fill="#F3D48B" d="M41 50s-6-3.5-6-7.5a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5Z"/></g>),
};

// Farm icon files use the same visual grammar as the inline general icons.
// Keep their names explicit so no untrusted path can become an image URL.
const FARM_ICON_NAMES = [
  "farm-walk", "mob-in", "mob-out", "cover-reading", "feed", "rain-gauge",
  "move-mob", "births", "deaths", "treatment", "hazard", "near-miss", "incident",
  "irrigation", "pond-level", "log", "more", "pasture", "fertiliser", "rainfall",
  "soil-test", "tractor", "medicines", "animal-tag", "stock-truck", "vet",
  "delivery", "contractor", "meeting", "deadline", "sun", "cloud", "rain",
  "wind", "frost",
] as const;
type FarmIconName = (typeof FARM_ICON_NAMES)[number];
function isFarmIcon(name: IllustratedIconName): name is FarmIconName {
  return (FARM_ICON_NAMES as readonly string[]).includes(name);
}

export type IllustratedIconName = keyof typeof artwork | FarmIconName;

// Approved illustrated artwork for farm destinations and the business icon refresh.
// All shared menu icons now use approved PNG artwork. Historical inline SVGs remain as editable source and rollback fallback.
const ILLUSTRATED_SHARED_ICONS: ReadonlySet<IllustratedIconName> = new Set([
  "livestock", "effluent", "camera", "quad", "weather",
  "banking", "sales", "purchases", "inventory", "settings",
  "shop", "team", "card", "phone", "key",
  "reassign", "duplicates", "form", "pipeline", "funnel",
  "reports", "chat", "mail", "ai", "accounting",
  "calendar", "crm", "documents", "offline", "photo", "payroll", "tax", "tax-return", "tax-code", "credit-note",
  "price", "coins", "currency", "receipt", "tagged-receipt", "awaiting", "inspect", "approval", "synced", "sync-pending",
  "analytics", "farm", "jobs", "location", "maps", "safety", "sensors", "flask", "rd-claim", "clock",
  "leave", "checklist", "scales", "vehicle", "apps", "csv", "spreadsheet", "database", "search", "social",
]);

export const BusinessArtwork = createContext(false);

/** Decorative illustration: always pair with a visible label. */
export function IllustratedIcon({ name, size = 40 }: { name: IllustratedIconName; size?: 28 | 32 | 40 | 48 | 56 }) {
  const mark = useContext(BusinessArtwork) && businessMark(undefined, name);
  if (mark) return <BusinessIcon name={mark} size={size} />;
  return (
    <span className={styles.icon} aria-hidden="true" style={{ width: size, height: size }}>
      {(isFarmIcon(name) || ILLUSTRATED_SHARED_ICONS.has(name)) ? (
        <Image src={`/illustrations/icons/${name}.png`} alt="" width={size} height={size} unoptimized />
      ) : (
        <svg viewBox="0 0 64 64" width={size} height={size} focusable="false">{artwork[name]}</svg>
      )}
    </span>
  );
}
