import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The farm side of Tohyee: farms, stock, effluent, spreading, weather, farm safety and
// the cameras. It builds on the books; the books don't build on it (docs/MODULE-BOUNDARIES.md).
const FARM_FOLDERS = ["farming", "livestock", "effluent", "spreading", "virtual-fencing", "farm-apps", "safety", "security-cameras", "camera-postbox", "weather"];

// Files outside the farm side that already reach into it. The list only gets shorter:
// take a file off when it no longer needs the farm side; don't add one.
const FARM_CROSSINGS = [
  "src/lib/ai-workspace/notebook.ts",
  "src/lib/ai/dairy-assessment-tools.ts",
  "src/lib/ai/dairy-visit-tools.ts",
  "src/lib/ai/farm-map-tools.ts",
  "src/lib/ai/farm-post-tools.ts",
  "src/lib/ai/farm-record-tools.ts",
  "src/lib/ai/farm-setup-read-tools.ts",
  "src/lib/ai/farm-setup-write-tools.ts",
  "src/lib/ai/farm-tools.ts",
  "src/lib/ai/herd-test-tools.ts",
  "src/lib/ai/linz-tools.ts",
  "src/lib/ai/livestock-read-tools.ts",
  "src/lib/ai/photo-tools.ts",
  "src/lib/ai/safety-camera-tools.ts",
  "src/lib/ai/spreading-tools.ts",
  "src/lib/analytics/farm-access.ts",
  "src/lib/analytics/farm-weather.ts",
  "src/lib/chat/messages.ts",
  "src/lib/chat/overview.ts",
  "src/lib/client/location-sharing.ts",
  "src/lib/demo/build/effluent.ts",
  "src/lib/demo/build/farm.ts",
  "src/lib/demo/build/livestock.ts",
  "src/lib/demo/build/safety.ts",
  "src/lib/demo/build/security.ts",
  "src/lib/demo/build/workspace.ts",
  "src/lib/demo/service.ts",
  "src/lib/native/device-reminders.ts",
  "src/lib/private-mail/filing.ts",
  "src/lib/private-mail/providers.ts",
  "src/lib/private-mail/store.ts",
  "src/lib/private-mail/sync.ts",
  "src/lib/records/extras.ts",
  "src/lib/reports/accountant-pack.ts",
  "src/lib/reports/financial-statements.ts",
  "src/lib/signing/inductions.ts",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "next-env.d.ts",
    // The Tohyee address Worker has its own tools and checks (see relay/README.md).
    "relay/**",
    // The Android app: Gradle's project, and the bundled page's built script.
    "android/**",
    "android-shell/www/**",
  ]),
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    ignores: [...FARM_FOLDERS.map((folder) => `src/lib/${folder}/**`), ...FARM_CROSSINGS],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: `^@/lib/(${FARM_FOLDERS.join("|")})(/|$)`,
              message: "The books don't build on the farm side (docs/MODULE-BOUNDARIES.md). Have the farm side call this code, or pass what's needed in.",
            },
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
