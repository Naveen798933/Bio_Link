# Python Mama V3 — Certificate & Transcript Generation Guide

## 1. Asset Pipeline
- Original certificate template (`1536×1024`): `assets/certificates/original-template.jpeg` (copied to `public/assets/certificates/original-template.jpeg`).
- Original badge medallions: `assets/certificates/badges/original/{bronze,silver,gold,platinum}.jpeg`.
- Transparent badge PNGs: generated via 4-connected border flood-fill segmentation (`server/src/scripts/prepareBadgeAssets.ts`) into `assets/certificates/badges/transparent/{bronze,silver,gold,platinum}.png` and `public/assets/certificates/badges/`, preserving all dark navy/espresso inner cores and ribbon text cleanly.

## 2. Tier Rules (Grand Final Assessment — 40 Questions)
| Score Range (/ 40) | Percentage | Tier |
|---|---|---|
| 0 – 23 | < 60% | Not Passed (Retry Allowed) |
| 24 – 27 | 60% – 67.5% | **Bronze** |
| 28 – 31 | 70% – 77.5% | **Silver** |
| 32 – 35 | 80% – 87.5% | **Gold** |
| 36 – 40 | 90% – 100% | **Platinum** |

## 3. Exact Overlay Calibration (`1536×1024`)
- **Student Name (`nameBox`)**: Centered at `x: 768, y: 424` with auto-shrinking font (`56px` down to `26px`) to accommodate long or Unicode names without clipping.
- **Total Points (`pointsValue`)**: Renders numeric score only (`x: 330, y: 722`) inside the template's pre-printed `______ / 1000` box (never duplicates `/1000`).
- **Final Quiz Score (`scoreValue`)**: Renders numeric percentage only (`x: 1256, y: 722`) inside the template's pre-printed `______ %` box (never duplicates `%`).
- **Awarded Badge (`badgeBox`)**: `contain`-fitted transparent PNG centered at `centerX: 768, centerY: 786` (`maxWidth: 266, maxHeight: 218`).
- **Date of Completion (`dateValue`)**: Centered above the date underline (`x: 332, y: 904`).
- **Verification QR Code (`qrBox`)**: Scannable QR placed cleanly at `x: 478, y: 824, size: 78`.
- **Certificate ID (`certIdLabel`)**: Centered at `x: 768, y: 964` below `KEEP LEARNING, KEEP EXPLORING`.

## 4. Generating Previews
Run `npx --prefix server tsx server/src/scripts/generateCertificatePreviews.ts` to regenerate labeled sample certificates (`preview-bronze.png`, `preview-silver.png`, `preview-gold.png`, `preview-platinum.png`, `preview-unicode.png`, `preview-platinum.pdf`, `preview-transcript.pdf`) into `public/assets/certificates/previews/`.
