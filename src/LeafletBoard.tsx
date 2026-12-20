import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { type DrivingRoute, type Shelter } from './delhiModel'
import type { Point } from './model'

type Pin = { id: string; point: Point; label: string }
type Track = { id: string; route: DrivingRoute; preview: boolean; committed: boolean }
type Props = {
  pickups: Pin[]
  shelters: Shelter[]
  destinations: Record<string, string>
  routes: Track[]
  focused: string
  onHover: (id: string) => void
  onFamily: (id: string) => void
  onShelters: (ids: string[]) => void
  onPoint: (point: Point) => void
  editing: boolean
  draft: Point | null
  fit: { kind: 'all' | 'family'; count: number } | null
  replay: number
  expanded: boolean
}
const latLng = ([lon, lat]: Point): L.LatLngTuple => [lat, lon]
const center: L.LatLngTuple = [28.645, 77.226]
const pinIcon = (label: string, style: string) => {
  const element = document.createElement('span')
  element.textContent = label
  return L.divIcon({
    html: element,
    className: 'map-pin ' + style,
    iconSize: [58, 28],
    iconAnchor: [29, 14],
  })
}

export function LeafletBoard(props: Props) {
  const el = useRef<HTMLDivElement>(null)
  const api = useRef<L.Map | null>(null)
  const current = useRef(props)
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)
  const view = useRef<{ center: L.LatLng; zoom: number } | null>(null)
  current.current = props

  useEffect(() => {
    const map = L.map(el.current!, {
      zoomControl: true,
      scrollWheelZoom: false,
      minZoom: 10,
      maxZoom: 19,
      maxBounds: [
        [28.34, 76.75],
        [29.02, 77.51],
      ],
      maxBoundsViscosity: 0.7,
    }).setView(view.current?.center || center, view.current?.zoom || 13)
    api.current = map
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
      updateWhenIdle: true,
    })
    let hadError = false
    tiles.on('loading', () => {
      hadError = false
    })
    tiles.on('tileerror', () => {
      hadError = true
      setFailed(true)
    })
    tiles.on('load', () => {
      if (!hadError) setFailed(false)
    })
    tiles.addTo(map)
    map.on('moveend', () => {
      view.current = { center: map.getCenter(), zoom: map.getZoom() }
    })
    map.on('click', (event: L.LeafletMouseEvent) => {
      if (current.current.editing) current.current.onPoint([event.latlng.lng, event.latlng.lat])
    })
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false, debounceMoveend: true }))
    observer.observe(el.current!)
    return () => {
      observer.disconnect()
      map.remove()
      api.current = null
    }
  }, [reload])

  // The signatures stay unchanged when the server sends a routine clock update.
  const markerKey = JSON.stringify([
    props.pickups,
    props.shelters.map((s) => s.nsCode),
    props.destinations,
  ])
  useEffect(() => {
    const map = api.current!
    const layers = L.layerGroup().addTo(map)
    const overlay = () => {
      layers.clearLayers()
      const { pickups, shelters, destinations } = current.current
      for (const pin of pickups) {
        const marker = L.marker(latLng(pin.point), {
          icon: pinIcon(pin.id, 'pickup-pin'),
          title: pin.label,
          alt: pin.label,
          zIndexOffset: 350,
        })
        marker.on('click', () => current.current.onFamily(pin.id))
        marker.on('mouseover', () => current.current.onHover(pin.id))
        marker.on('mouseout', () => current.current.onHover(''))
        marker.addTo(layers)
        const element = marker.getElement()
        if (element) {
          element.dataset.family = pin.id
          element.addEventListener('focus', () => current.current.onHover(pin.id))
          element.addEventListener('blur', () => current.current.onHover(''))
        }
      }
      // Cluster only directory pins. Active and same-site entries can share a selectable group.
      const groups: { location: L.Point; items: Shelter[] }[] = []
      for (const site of shelters) {
        const location = map.latLngToLayerPoint(latLng(site.point))
        const group = groups.find((g) => g.location.distanceTo(location) < 36)
        if (group) group.items.push(site)
        else groups.push({ location, items: [site] })
      }
      for (const { items } of groups) {
        const active = items.find((s) => Object.values(destinations).includes(s.nsCode))
        const representative = active || items[0]
        const label =
          items.length === 1
            ? 'NS ' + representative.nsCode
            : active
              ? 'NS ' + active.nsCode + ' +' + (items.length - 1)
              : items.length + ' sites'
        const marker = L.marker(latLng(representative.point), {
          icon: pinIcon(
            label,
            'roof-pin ' + (active ? 'active-pin' : '') + (items.length > 1 ? ' cluster-pin' : ''),
          ),
          title:
            items.length > 1 ? items.length + ' nearby directory shelters' : representative.displayName,
          alt: items.map((item) => item.displayName).join(', '),
          zIndexOffset: active ? 180 : 0,
        })
        marker.on('click', () => current.current.onShelters(items.map((item) => item.nsCode)))
        marker.addTo(layers)
        if (marker.getElement())
          marker.getElement()!.dataset.shelters = items.map((s) => s.nsCode).join(' ')
      }
    }
    overlay()
    map.on('zoomend', overlay)
    return () => {
      map.off('zoomend', overlay)
      layers.remove()
    }
  }, [markerKey, reload])

  const routeKey = JSON.stringify(
    props.routes.map((r) => [
      r.id,
      r.preview,
      r.committed,
      r.route.origin,
      r.route.destination,
      r.route.measuredOn,
      r.route.seconds,
    ]),
  )
  useEffect(() => {
    const map = api.current!
    const routes = L.layerGroup().addTo(map)
    const ctx = current.current
    const selected = ctx.routes.find((t) => t.id === ctx.focused && !t.preview)
    const focusedCode = selected?.route.shelter
    el.current?.querySelectorAll<HTMLElement>('.map-pin').forEach((node) => {
      node.classList.toggle(
        'pin-focused',
        node.dataset.family === ctx.focused ||
          (!!focusedCode && (node.dataset.shelters?.split(' ').includes(focusedCode) ?? false)),
      )
    })
    const ordered = [...ctx.routes].sort(
      (a, b) => Number(a.id === ctx.focused) - Number(b.id === ctx.focused),
    )
    for (const track of ordered) {
      const focused = ctx.focused === track.id
      const opacity = !ctx.focused || focused ? 0.96 : 0.3
      const main = track.preview ? '#ffcb7e' : track.committed ? '#a4eee1' : '#46dcb0'
      L.geoJSON(track.route.geometry, {
        interactive: false,
        style: { color: '#102839', opacity: opacity * 0.72, weight: focused ? 10 : 7 },
      }).addTo(routes)
      L.geoJSON(track.route.geometry, {
        style: {
          color: main,
          opacity,
          weight: focused ? 5 : 3.5,
          dashArray: track.preview ? '4 7' : track.committed ? '12 6' : undefined,
        },
      })
        .on('click', () => ctx.onFamily(track.id))
        .addTo(routes)
    }
    return () => {
      routes.remove()
    }
  }, [routeKey, props.focused, markerKey, reload])

  const fit = props.fit
  useEffect(() => {
    if (!fit) return
    const map = api.current!
    const ctx = current.current
    const chosen = ctx.routes.find((r) => r.id === ctx.focused && !r.preview)
    const fallback = ctx.pickups.find((p) => p.id === ctx.focused)
    if (fit.kind === 'family' && chosen) {
      map.fitBounds(L.latLngBounds(chosen.route.geometry.coordinates.map(latLng)), {
        padding: [55, 55],
        maxZoom: 16,
      })
    } else if (fit.kind === 'family' && fallback) {
      map.setView(latLng(fallback.point), 15)
    } else {
      const points = [...ctx.pickups.map((p) => p.point), ...ctx.shelters.map((s) => s.point)]
      if (points.length)
        map.fitBounds(L.latLngBounds(points.map(latLng)), { padding: [34, 30], maxZoom: 14 })
    }
  }, [fit])

  const draft = props.draft
  useEffect(() => {
    if (!draft) return
    const map = api.current!
    const pin = L.marker(latLng(draft), {
      icon: pinIcon('Move me', 'pickup-pin'),
      draggable: true,
      zIndexOffset: 500,
    })
    pin.on('dragend', () => {
      const p = pin.getLatLng()
      current.current.onPoint([p.lng, p.lat])
    })
    pin.addTo(map)
    return () => {
      pin.remove()
    }
  }, [draft, reload])

  const replay = props.replay
  useEffect(() => {
    if (!replay) return
    const { focused, routes } = current.current
    const route = routes.find((r) => r.id === focused && !r.preview)
    const map = api.current!
    if (!route) return
    const points = route.route.geometry.coordinates.map((point) => L.latLng(latLng(point)))
    const distances = [0]
    for (let i = 1; i < points.length; i++)
      distances.push(distances[i - 1] + points[i - 1].distanceTo(points[i]))
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const van = L.marker(reduced ? points.at(-1)! : points[0], {
      icon: pinIcon('Van', 'van-pin'),
      zIndexOffset: 1000,
      title: 'Simulated rescue van',
    }).addTo(map)
    let frame = 0,
      index = 1
    const start = performance.now()
    const draw = (now: number) => {
      const progress = Math.min(1, (now - start) / 6200)
      const distance = distances.at(-1)! * progress
      while (index < points.length - 1 && distances[index] < distance) index++
      const fraction = (distance - distances[index - 1]) / (distances[index] - distances[index - 1] || 1)
      const a = points[index - 1],
        b = points[index]
      van.setLatLng([a.lat + (b.lat - a.lat) * fraction, a.lng + (b.lng - a.lng) * fraction])
      if (progress < 1) frame = requestAnimationFrame(draw)
    }
    if (!reduced) frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      van.remove()
    }
  }, [replay, routeKey, props.focused, reload])

  return (
    <div className={'leaflet-stage' + (props.expanded ? ' expanded-stage' : '')}>
      <div
        ref={el}
        className={'leaflet-canvas' + (props.editing ? ' placing' : '')}
        aria-label="Interactive Delhi map"
      />
      {failed && (
        <div className="tile-warning" role="status">
          Street tiles unavailable{' '}
          <button
            onClick={() => {
              setFailed(false)
              setReload((n) => n + 1)
            }}
          >
            Retry tiles
          </button>
        </div>
      )}
    </div>
  )
}
