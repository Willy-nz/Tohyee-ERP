import type { Menu } from "@/components/navigation";

/**
 * The Farm app's top bar: the same five places
 * as the phone's bottom tabs, with Effluent beside them, and everything
 * else on the farm under More. Livestock valuation and co-op shares stay
 * linked to the books; they open in Accounting where they live.
 */
export const FARM_MENUS: Menu[] = [
  { label: "Today", href: "/operations/farm", module: "farming", groups: [], area: ["/operations/farm"] },
  { label: "Map", href: "/operations/farm/map", module: "farming", groups: [], area: ["/operations/farm/map", "/operations/farm/tractor"] },
  { label: "Log", href: "/operations/farm/log", module: "farming", groups: [], area: ["/operations/farm/log"] },
  { label: "Chat", href: "/operations/farm/chat", module: "farming", groups: [], area: ["/operations/farm/chat"] },
  { label: "Safety", href: "/operations/farm/safety", module: "farming", groups: [], area: ["/operations/farm/safety", "/operations/farming/safety"] },
  { label: "Effluent", href: "/operations/farm/effluent", module: "farming", groups: [], area: ["/operations/farm/effluent"] },
  {
    label: "More",
    module: "farming",
    // Its first link (Farms and paddocks) is drawn as a map; the menu is the whole farm.
    art: "farm",
    tiles: true,
    area: ["/operations/farm/more", "/operations/farm/offline", "/operations/farm/security", "/operations/farm/mobs", "/operations/farm/medicines", "/operations/farm/animals", "/operations/farm/timeline", "/operations/farm/weather", "/operations/farm/water", "/operations/farming"],
    // The everyday pages first; year-end and money sit together near the end.
    groups: [
      {
        heading: "Paddocks and feed",
        links: [
          { href: "/operations/farming", label: "Farms and paddocks" },
          { href: "/operations/farm/water", label: "Water pipes" },
          { href: "/operations/farming/pasture", label: "Pasture and feed" },
          { href: "/operations/farming/soil", label: "Soil tests" },
          { href: "/operations/farming/fertiliser", label: "Fertiliser plans" },
          { href: "/operations/farming/compare", label: "All farms compared", tile: "Compare farms" },
          { href: "/operations/farming/import", label: "Import paddock shapes", minRole: "bookkeeper", tile: "Import shapes" },
        ],
      },
      {
        heading: "Stock",
        links: [
          { href: "/operations/farm/mobs", label: "Mobs" },
          { href: "/operations/farm/animals", label: "Animals" },
          { href: "/operations/farm/medicines", label: "Medicines" },
          { href: "/operations/farming/herd-tests", label: "Herd tests" },
          { href: "/operations/farming/dairy-assessments", label: "Dairy assessments" },
          { href: "/operations/farming/virtual-fencing", label: "Virtual fencing" },
        ],
      },
      {
        heading: "Weather",
        links: [
          { href: "/operations/farming/rainfall", label: "Rainfall" },
          { href: "/operations/farm/weather", label: "Weather forecast" },
        ],
      },
      {
        heading: "Jobs and records",
        links: [
          { href: "/operations/farming/calendar", label: "Farm calendar" },
          { href: "/operations/farming/tasks", label: "Tasks" },
          { href: "/operations/farm/timeline", label: "Farm timeline" },
          { href: "/operations/farming/notebook", label: "Farm notebook" },
          { href: "/operations/farm/tractor", label: "Tractor mode" },
          { href: "/operations/farm/security", label: "Security" },
        ],
      },
      {
        heading: "Year end and money",
        links: [
          { href: "/operations/livestock", label: "Livestock", module: "livestock" },
          { href: "/operations/livestock/valuation", label: "Livestock valuation", module: "livestock" },
          { href: "/operations/farming/co-op-shares", label: "Co-op shares" },
          { href: "/operations/farming/fuel-refund", label: "Fuel excise refund", minRole: "bookkeeper", tile: "Fuel refund" },
          { href: "/operations/farming/benchmarks", label: "Benchmarks" },
        ],
      },
      {
        heading: "Apps and this device",
        links: [
          { href: "/operations/farming/apps", label: "Farm apps" },
          { href: "/operations/farm/offline", label: "Offline on this device", tile: "Offline" },
          { href: "/get-tohyee", label: "Get Tohyee on this device", tile: "Get the app" },
        ],
      },
    ],
  },
];
