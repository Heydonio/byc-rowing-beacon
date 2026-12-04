"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import { CLUB } from "@/config/clubData";
import type { BoatView } from "@/lib/boatState";
import type { Ping } from "@/lib/types";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

function pinIcon(v: BoatView, selected: boolean) {
  const h = v.session.last_heading;
  const glyph =
    h != null
      ? `<svg class="byc-pin__arrow" viewBox="0 0 20 20" style="transform:rotate(${Math.round(h)}deg)"><path d="M10 1 16 18 10 13.5 4 18Z"/></svg>`
      : `<span class="byc-pin__dot"></span>`;
  return L.divIcon({
    className: "byc-pin-wrap",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div class="byc-pin byc-pin--${v.tone}${selected ? " is-selected" : ""}">${glyph}<span class="byc-pin__label">${escapeHtml(
      v.session.boat_name,
    )}</span></div>`,
  });
}

/** Keeps Leaflet's size right when the panel beside it changes, and moves the view on request. */
function MapController({
  boats,
  selected,
  trail,
  fitRequest,
}: {
  boats: BoatView[];
  selected: BoatView | null;
  trail: Ping[];
  fitRequest: number;
}) {
  const map = useMap();

  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);

  const selId = selected?.session.id;
  const hasTrail = trail.length > 0;
  useEffect(() => {
    if (!selected) return;
    const pts: [number, number][] = trail.map((p) => [p.lat, p.lng]);
    const s = selected.session;
    if (s.last_lat != null && s.last_lng != null) pts.push([s.last_lat, s.last_lng]);
    if (pts.length >= 2) map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 15 });
    else if (pts.length === 1) map.setView(pts[0], 15);
    // Re-fit only when a boat is picked or its trail first arrives, not on every ping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selId, hasTrail]);

  useEffect(() => {
    if (!fitRequest) return;
    const pts: [number, number][] = [[CLUB.harbour.lat, CLUB.harbour.lng]];
    for (const b of boats) {
      if (b.session.last_lat != null && b.session.last_lng != null) pts.push([b.session.last_lat, b.session.last_lng]);
    }
    if (pts.length === 1) map.setView(pts[0], CLUB.harbour.zoom);
    else map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitRequest]);

  return null;
}

export default function ShoreMap({
  boats,
  selectedId,
  trail,
  night,
  fitRequest,
  onSelect,
}: {
  boats: BoatView[];
  selectedId: string | null;
  trail: Ping[];
  night: boolean;
  fitRequest: number;
  onSelect: (id: string) => void;
}) {
  const selected = boats.find((b) => b.session.id === selectedId) ?? null;
  const trailPts: [number, number][] = trail.map((p) => [p.lat, p.lng]);
  if (selected?.session.last_lat != null && selected.session.last_lng != null) {
    trailPts.push([selected.session.last_lat, selected.session.last_lng]);
  }

  return (
    <MapContainer
      center={[CLUB.harbour.lat, CLUB.harbour.lng]}
      zoom={CLUB.harbour.zoom}
      className={`h-full w-full ${night ? "byc-night" : ""}`}
      zoomControl
      attributionControl
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      {trailPts.length >= 2 && (
        <>
          <Polyline positions={trailPts} pathOptions={{ color: "#ffb000", weight: 4, opacity: 0.9 }} />
          <CircleMarker
            center={trailPts[0]}
            radius={6}
            pathOptions={{ color: "#ffb000", fillColor: "#000", fillOpacity: 1, weight: 3 }}
          />
        </>
      )}
      {boats.map((b) =>
        b.session.last_lat != null && b.session.last_lng != null ? (
          <Marker
            key={b.session.id}
            position={[b.session.last_lat, b.session.last_lng]}
            icon={pinIcon(b, b.session.id === selectedId)}
            zIndexOffset={b.tone === "alert" ? 1000 : b.tone === "warn" ? 500 : 0}
            eventHandlers={{ click: () => onSelect(b.session.id) }}
          />
        ) : null,
      )}
      <MapController boats={boats} selected={selected} trail={trail} fitRequest={fitRequest} />
    </MapContainer>
  );
}
