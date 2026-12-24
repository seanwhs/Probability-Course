# Schemas

Every data type in the portal has an explicit, build-validated JSON Schema.

| File | Instance | Consumed by |
|---|---|---|
| `story.schema.json` | story objects (standalone reference; also inlined in `topics.schema.json#/definitions/story`) | `js/render.js` |
| `topics.schema.json` | `content/phase-0N.json` | `js/render.js`, `build.mjs` |
| `exams.schema.json` | `content/bank/phase-0N.problems.json` | `js/worksheet.js`, `build.mjs` |
| `masteryState.schema.json` | localStorage `pp:mastery:v1` (data form) and export envelope (envelope form) | `js/mastery.js`, `verify.mjs` |
| `worksheetExport.schema.json` | worksheet exports (build-time and runtime) | `build.mjs`, `js/worksheet.js` |
| `mathRenderConfig.schema.json` | `content/math-config.json` | `js/mathrender.js`, `build.mjs` |

The validator used by `build.mjs` (and `verify.mjs`) implements the subset of
JSON Schema 2020-12 that these schemas use: `type`, `enum`, `const`, `required`,
`properties`, `additionalProperties`, `items`, `minItems`, `minimum`, `maximum`,
`pattern`, `patternProperties`, `allOf`/`if`/`then`, and local `$ref`
(`#/definitions/…`). Any schema extension must either stay inside that subset or
upgrade the validator — silent acceptance of unknown keywords is treated as a
build failure in `verify.mjs`, which checks that every keyword used by every
schema is in the validator's supported set.

Authoring rules:

1. **Rigor levels are exclusive.** A block carries exactly one `rigor` value;
   duplication across modes is a schema-breaking anti-pattern.
2. **Illustrative parameters carry the literal marking string** `"illustrative
   modeling parameter"` — the UI chip is rendered from this field, and
   `verify.mjs` greps for unmarked public-system numbers in narratives.
3. **Lab metadata is mandatory**: seed policy, sample size, estimator, and the
   "observe as n grows" note must be authored, not inferred.
4. **IDs are namespaced and pattern-checked** (`phase-0N`, `p1-topic-name`,
   `story-p1-name`, `trap-p1-name`, `lab-p1-name`, `q-p1-01`).
