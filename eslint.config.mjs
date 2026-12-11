import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Cap legacy files at their measured maximum. New files use the default
// ceiling, and these exceptions can be lowered as existing flows are simplified.
const legacyComplexity = {
  "src/components/composer/document-composer.tsx": 50,
  "src/components/envelopes/envelope-detail-shell.tsx": 108,
  "src/components/envelopes/prepare-live-shell.tsx": 72,
  "src/components/envelopes/review-shell.tsx": 34,
  "src/components/envelopes/signers-shell.tsx": 52,
  "src/components/settings/people-panel.tsx": 33,
  "src/components/settings/security-panel.tsx": 68,
  "src/components/settings/teams-panel.tsx": 33,
  "src/components/setup/setup-shell.tsx": 61,
  "src/components/signing/signing-live-shell.tsx": 123,
  "src/components/templates/bulk-send-shell.tsx": 45,
  "src/lib/bulk-send-presentation.ts": 43,
  "src/lib/bulk-send.ts": 33,
  "src/lib/composer/docx.ts": 47,
  "src/lib/composer/editor.ts": 54,
  "src/lib/composer/layout.ts": 47,
  "src/lib/composer/sanitize.ts": 77,
  "src/lib/composer/zip.ts": 37,
  "src/lib/draft-fields-race.test.ts": 59,
  "src/lib/envelopes.ts": 57,
  "src/lib/provider-signing.ts": 37,
  "src/lib/retention-job.test.ts": 53,
  "src/lib/same-second-send-audit.test.ts": 58,
  "src/lib/services/icp-chain-preflight.ts": 38,
  "src/lib/services/pdf-finalize.ts": 35,
  "src/lib/services/pdf-ltv.ts": 50,
  "src/lib/services/signing-provider-test-support.ts": 51,
  "src/lib/services/whatsapp-receipts.ts": 34,
  "src/lib/signer-data.test.ts": 35,
  "src/lib/signing.ts": 61,
  "src/lib/void-envelope.test.ts": 39,
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { rules: { complexity: ["error", 30] } },
  ...Object.entries(legacyComplexity).map(([file, max]) => ({
    files: [file],
    rules: { complexity: ["error", max] },
  })),
  {
    // eslint-plugin-react-hooks 7 added React Compiler rules. The field
    // editor predates them. They stay visible as warnings until the editor
    // is refactored, rather than being rewritten as part of an upgrade.
    files: ["src/components/envelopes/prepare-live-shell.tsx"],
    rules: {
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  globalIgnores([
    ".next/**",
    ".data/**",
    "coverage/**",
    "next-env.d.ts",
    "out/**",
    "build/**",
    "public/pdfjs/**",
  ]),
]);

export default eslintConfig;
