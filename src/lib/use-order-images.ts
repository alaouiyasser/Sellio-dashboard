'use client'
// Reads the product photos of the orders on screen once per session (small cache, one request per page of orders).
import { useEffect, useState } from 'react'
import { confirmApi } from './confirm-api'
import { missingIds, type OrderImages } from './product-images'

const cache = new Map<string, OrderImages>()
const asked = new Set<string>()

export function useOrderImages(ids: string[]): Record<string, OrderImages> {
  const key = ids.join(',')
  const [, bump] = useState(0)
  useEffect(() => {
    const todo = missingIds(ids, asked)
    if (!todo.length) return
    todo.forEach((id) => asked.add(id))
    let alive = true
    confirmApi.images(todo)
      .then((r) => { for (const [id, v] of Object.entries(r.orders ?? {})) cache.set(id, v); if (alive) bump((n) => n + 1) })
      .catch(() => { todo.forEach((id) => asked.delete(id)) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids' content is the key
  }, [key])
  const out: Record<string, OrderImages> = {}
  for (const id of ids) { const v = cache.get(id); if (v) out[id] = v }
  return out
}
