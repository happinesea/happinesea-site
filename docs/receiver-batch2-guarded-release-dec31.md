# R6DS / R9DS / R8SM guarded publication candidate

This publication copy uses the reviewed source artifacts at RadiolinkManual commit `ebe86d0bf67efd358fce58271a768983facc9b33`, merged by source PR #73. Publication qualification remains pending independent production W5; technical confirmation is unchanged.

The profile pins the original PDF, canonical translation, layout, independent W3 translation QA, independent W5 record, guarded receipt, generated MDX, preparation tools and previous site MDX. Tool checkout bytes and committed Git blobs are separately pinned because the reviewed Windows checkout uses CRLF. Source W5 remains `WEB_HOLD` / `PASSED_WITH_SOURCE_HOLDS`; public production W5 is pending independent review.

Prepare locally with `node scripts/prepare-receiver-batch2-guarded-release.mjs <source-checkout> --write`. The adapter uses normal `tools.web_edition.build(..., withhold_operations=True)` and `buildGuardedRelease`. It copies only the three guarded MDX pages and their explicitly pinned displayed figures. Full review and preview assets are excluded.

All 43 / 36 / 35 translation unit IDs and legacy heading destinations remain. Two historical FHSS/DSSS heading aliases are attached to the corresponding source title location. Specifications retain 8 / 8 / 12 rows. Original figure bytes and source warnings remain, including the R8SM WARNING heading. Edition numbers and dates remain unknown.

R6DS binding, R9DS disputed mode/binding operations, and the R8SM continuous-press and powered propeller instructions remain withheld exactly as recorded in the profile. The disputed R9DS `r9ds-p3-f1.jpeg` public asset is removed; preparation and unit verification scan all public files for same-byte aliases using size and SHA-256. R8SM's three omitted repeated logos remain available at their old URLs for compatibility; they are decorative legacy assets, separate from withheld safety instructions.

Only these three records are appended to the guarded registry and only their existing initial-release bindings change. The AT10 II, R6DSM and R8FM guarded entries are preserved. This candidate records preparation and verification; merge and deployment are separate actions.

Author verification: 272 unit tests passed; Astro check reported 0 errors, warnings and hints; ESLint and formatting passed; production build passed; 43 production dist tests passed; 10 desktop/mobile receiver browser tests passed. These are implementation checks, with independent production W5 still pending. The adapter was rerun after verification and retained the same public MDX hashes.

独立本番候補W5は `receiver-batch2-production-qa-dec31.json` で受け入れ済み。保留制御付き部分公開の合格で、全文WEB_READYではない。作成時点のproof／registry内PENDINGはこのSHA付き独立証跡で更新判定する。9表示幅、114翻訳単位、12図配置、仕様表と旧アンカーを確認した。CI・本番公開・公開後QAは別途記録する。
