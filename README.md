# dxf-layer-audit

Zero-dependency TypeScript parser and CLI for auditing ASCII `.dxf` drawings exported from **AutoCAD** and **ArchiCAD** — no CAD installation required.

## What It Checks
- Lists every layer and counts entities per layer (`LINE`, `LWPOLYLINE`, `CIRCLE`, `ARC`, `TEXT`, `INSERT`, etc.)
- Detects **unused / empty layers** declared in the `TABLES` section
- Calculates **total line/polyline/arc/circle length** per layer (useful for walls, piping, and cabling takeoffs)
- Calculates **total closed area** for closed `LWPOLYLINE` contours and `CIRCLE` entities
- Exports clean CSV reports ready for Excel / Google Sheets

## Quick Start

```bash
npm install
npm test
npm run check-types
```

## CLI Usage

```bash
# Pretty table output on the included sample floorplan
npm run demo

# Export CSV report
node dist/cli.js samples/floorplan.dxf --csv
```

## Library Usage

```ts
import { readFileSync } from 'node:fs'
import { auditDxf, formatAuditAsCsv } from './src/index.js'

const dxf = readFileSync('samples/floorplan.dxf', 'utf8')
const report = auditDxf(dxf)

console.log('Unused layers:', report.unusedLayers)
console.log(formatAuditAsCsv(report))
```

## License
MIT
