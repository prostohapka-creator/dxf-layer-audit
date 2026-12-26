import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { auditDxf, formatAuditAsCsv } from '../src/index.ts'

describe('auditDxf', () => {
  it('audits layers, lengths, closed areas, and unused layers in a floorplan DXF', () => {
    const sample = readFileSync(
      new URL('../samples/floorplan.dxf', import.meta.url),
      'utf8',
    )
    const report = auditDxf(sample)

    assert.equal(report.totalEntities, 4)
    assert.deepEqual(report.unusedLayers, ['TEMP_UNUSED'])

    const walls = report.layers.find((l) => l.layer === 'WALLS')
    assert.ok(walls)
    assert.equal(walls.entityCount, 2)
    assert.equal(walls.totalLength, 10000)
    assert.equal(walls.totalArea, 0)

    const rooms = report.layers.find((l) => l.layer === 'ROOMS')
    assert.ok(rooms)
    assert.equal(rooms.totalLength, 20000)
    assert.equal(rooms.totalArea, 24000000)

    const columns = report.layers.find((l) => l.layer === 'COLUMNS')
    assert.ok(columns)
    assert.equal(columns.totalLength, 1256.64)
    assert.equal(columns.totalArea, 125663.71)
  })

  it('computes arc length accurately across wrap-around angles', () => {
    const dxf = [
      '0', 'SECTION', '2', 'ENTITIES',
      '0', 'ARC', '8', 'CURVES',
      '40', '100', '50', '270', '51', '90',
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n')

    const report = auditDxf(dxf)
    assert.equal(report.layers[0].layer, 'CURVES')
    assert.equal(report.layers[0].totalLength, 314.16)
  })

  it('exports audit report as CSV', () => {
    const sample = readFileSync(
      new URL('../samples/floorplan.dxf', import.meta.url),
      'utf8',
    )
    const csv = formatAuditAsCsv(auditDxf(sample))
    const lines = csv.split('\n')

    assert.equal(lines[0], '"Layer","Entities","Total Length","Total Area","Unused"')
    assert.ok(lines.some((l) => l === '"TEMP_UNUSED",0,0.00,0.00,Yes'))
    assert.ok(lines.some((l) => l === '"WALLS",2,10000.00,0.00,No'))
  })
})
