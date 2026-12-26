export interface LayerStats {
  layer: string
  entityCount: number
  entityTypes: Record<string, number>
  totalLength: number
  totalArea: number
  isUnused: boolean
}

export interface DxfAuditReport {
  layers: LayerStats[]
  unusedLayers: string[]
  totalEntities: number
  totalLength: number
  totalArea: number
}

interface DxfPair {
  code: number
  value: string
}

function parsePairs(dxfText: string): DxfPair[] {
  const lines = dxfText.split(/\r?\n/)
  const pairs: DxfPair[] = []

  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i].trim(), 10)
    if (Number.isNaN(code)) continue
    pairs.push({ code, value: lines[i + 1].trim() })
  }

  return pairs
}

function polygonArea(points: Array<{ x: number; y: number }>): number {
  if (points.length < 3) return 0
  let sum = 0
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) / 2
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function ensureLayer(map: Map<string, LayerStats>, name: string): LayerStats {
  const key = name || '0'
  let entry = map.get(key)
  if (!entry) {
    entry = {
      layer: key,
      entityCount: 0,
      entityTypes: {},
      totalLength: 0,
      totalArea: 0,
      isUnused: true,
    }
    map.set(key, entry)
  }
  return entry
}

/**
 * Audits an ASCII DXF file exported from AutoCAD or ArchiCAD.
 * Computes per-layer entity counts, unused layers, total lengths (LINE, LWPOLYLINE,
 * CIRCLE, ARC), and closed areas (closed LWPOLYLINE, CIRCLE).
 */
export function auditDxf(dxfText: string): DxfAuditReport {
  const pairs = parsePairs(dxfText)
  const layerMap = new Map<string, LayerStats>()

  let section = ''
  let inLayerRecord = false
  let i = 0

  while (i < pairs.length) {
    const { code, value } = pairs[i]

    if (code === 0 && value === 'SECTION') {
      const next = pairs[i + 1]
      if (next && next.code === 2) {
        section = next.value.toUpperCase()
        i += 2
        continue
      }
    }

    if (code === 0 && value === 'ENDSEC') {
      section = ''
      inLayerRecord = false
      i += 1
      continue
    }

    if (section === 'TABLES') {
      if (code === 0) {
        inLayerRecord = value === 'LAYER'
      } else if (inLayerRecord && code === 2 && value) {
        ensureLayer(layerMap, value)
      }
      i += 1
      continue
    }

    if (section === 'ENTITIES' && code === 0 && value !== 'ENDSEC') {
      const entityType = value.toUpperCase()
      const entityPairs: DxfPair[] = []
      i += 1
      while (i < pairs.length && pairs[i].code !== 0) {
        entityPairs.push(pairs[i])
        i += 1
      }

      const layerName =
        entityPairs.find((p) => p.code === 8)?.value || '0'
      const stats = ensureLayer(layerMap, layerName)
      stats.entityCount += 1
      stats.isUnused = false
      stats.entityTypes[entityType] = (stats.entityTypes[entityType] ?? 0) + 1

      if (entityType === 'LINE') {
        const x1 = Number(entityPairs.find((p) => p.code === 10)?.value ?? 0)
        const y1 = Number(entityPairs.find((p) => p.code === 20)?.value ?? 0)
        const z1 = Number(entityPairs.find((p) => p.code === 30)?.value ?? 0)
        const x2 = Number(entityPairs.find((p) => p.code === 11)?.value ?? 0)
        const y2 = Number(entityPairs.find((p) => p.code === 21)?.value ?? 0)
        const z2 = Number(entityPairs.find((p) => p.code === 31)?.value ?? 0)
        stats.totalLength += Math.hypot(x2 - x1, y2 - y1, z2 - z1)
      } else if (entityType === 'CIRCLE') {
        const r = Number(entityPairs.find((p) => p.code === 40)?.value ?? 0)
        if (r > 0) {
          stats.totalLength += 2 * Math.PI * r
          stats.totalArea += Math.PI * r * r
        }
      } else if (entityType === 'ARC') {
        const r = Number(entityPairs.find((p) => p.code === 40)?.value ?? 0)
        const startDeg = Number(entityPairs.find((p) => p.code === 50)?.value ?? 0)
        const endDeg = Number(entityPairs.find((p) => p.code === 51)?.value ?? 0)
        if (r > 0) {
          let sweep = endDeg - startDeg
          if (sweep <= 0) sweep += 360
          stats.totalLength += r * ((sweep * Math.PI) / 180)
        }
      } else if (entityType === 'LWPOLYLINE') {
        const flags = Number(entityPairs.find((p) => p.code === 70)?.value ?? 0)
        const isClosed = (flags & 1) === 1
        const vertices: Array<{ x: number; y: number }> = []
        let pendingX: number | null = null

        for (const p of entityPairs) {
          if (p.code === 10) {
            pendingX = Number(p.value)
          } else if (p.code === 20 && pendingX !== null) {
            vertices.push({ x: pendingX, y: Number(p.value) })
            pendingX = null
          }
        }

        for (let v = 0; v + 1 < vertices.length; v += 1) {
          stats.totalLength += Math.hypot(
            vertices[v + 1].x - vertices[v].x,
            vertices[v + 1].y - vertices[v].y,
          )
        }
        if (isClosed && vertices.length >= 2) {
          const first = vertices[0]
          const last = vertices[vertices.length - 1]
          stats.totalLength += Math.hypot(first.x - last.x, first.y - last.y)
          stats.totalArea += polygonArea(vertices)
        }
      }

      continue
    }

    i += 1
  }

  const layers = Array.from(layerMap.values())
    .map((l) => ({
      ...l,
      totalLength: round2(l.totalLength),
      totalArea: round2(l.totalArea),
    }))
    .sort((a, b) => a.layer.localeCompare(b.layer))

  return {
    layers,
    unusedLayers: layers.filter((l) => l.isUnused).map((l) => l.layer),
    totalEntities: layers.reduce((sum, l) => sum + l.entityCount, 0),
    totalLength: round2(layers.reduce((sum, l) => sum + l.totalLength, 0)),
    totalArea: round2(layers.reduce((sum, l) => sum + l.totalArea, 0)),
  }
}

export function formatAuditAsCsv(report: DxfAuditReport): string {
  const header = '"Layer","Entities","Total Length","Total Area","Unused"'
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = report.layers.map((l) =>
    [
      escape(l.layer),
      String(l.entityCount),
      l.totalLength.toFixed(2),
      l.totalArea.toFixed(2),
      l.isUnused ? 'Yes' : 'No',
    ].join(','),
  )
  return [header, ...rows].join('\n')
}
