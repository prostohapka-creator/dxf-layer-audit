#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { auditDxf, formatAuditAsCsv } from './index.js'

const args = process.argv.slice(2)
const filePath = args.find((a) => !a.startsWith('--'))
const csvMode = args.includes('--csv')

if (!filePath) {
  console.error('Usage: dxf-layer-audit <drawing.dxf> [--csv]')
  process.exit(1)
}

const content = readFileSync(filePath, 'utf8')
const report = auditDxf(content)

if (csvMode) {
  console.log(formatAuditAsCsv(report))
} else {
  console.table(
    report.layers.map((l) => ({
      Layer: l.layer,
      Entities: l.entityCount,
      Length: l.totalLength,
      Area: l.totalArea,
      Unused: l.isUnused ? 'Yes' : 'No',
    })),
  )
  if (report.unusedLayers.length > 0) {
    console.log(`Unused layers: ${report.unusedLayers.join(', ')}`)
  }
}
