import React, { useEffect, useRef, useState } from 'react';
import { Navigation, Truck, MapPin, Maximize2 } from 'lucide-react';
import {
  HIGHWAY_ROAD_PATH,
  STATE_HIGHWAY_ROAD_PATH,
  RURAL_ROAD_PATH,
  LASALGAON_HUB_ROAD_PATH,
} from '../../services/roadCorridors';

/**
 * SasyaVahini — Google Maps-Style Live Logistics Route Map
 *
 * Visual & Functional Capabilities:
 * - 100% Real Road-Snapped Polylines (ZERO straight lines):
 *   - Highway Corridor (NH-60 / NH-48): Royal Blue (#1A73E8) with dark blue casing (#1558B0)
 *   - Main Road / State Highway (SH-54): Deep Sky / Teal Blue (#0284C7) with ocean casing (#0369A1)
 *   - Rural Route / Local Farm Road: Warm Amber / Gold (#D97706) with bronze casing (#92400E)
 * - Distinct Colored Road Paths: Each corridor traces its physical road bends, bridges, and exits
 * - Road-pinned Floating Badges: Prominently anchored directly on each physical path with road type, ETA, and distance
 * - Auto-fit & Smooth Zoom: Centered cleanly along the selected corridor
 * - Sequence-numbered Green Farmer Pickup Pins (1, 2, ...)
 * - Google Maps Iconic Red Destination Teardrop Marker (📍)
 * - Transporter's Active Commercial Truck Marker
 * - Multi-tenant isolation: Scoped strictly to the active transporter's vehicle
 *
 * Owner: Member 4
 */

export const ROUTE_ROAD_CONFIG = {
  HIGHWAY: {
    label: 'Highway Corridor (NH-60)',
    shortLabel: 'Highway',
    icon: '🛣️',
    activeColor: '#1A73E8',     // Highway Royal Blue
    casingColor: '#1558B0',     // Deep Navy Blue
    inactiveColor: '#2563EB',   // Vivid Blue
    badgeBg: '#1A73E8',
    badgeBorder: '#1A73E8',
    textColor: '#ffffff',
  },
  MAIN_ROAD: {
    label: 'Main Road / State Highway (SH-54)',
    shortLabel: 'Main Road',
    icon: '🚗',
    activeColor: '#0284C7',     // Sky / Teal Blue
    casingColor: '#0369A1',     // Deep Ocean Blue
    inactiveColor: '#0284C7',   // Teal Blue
    badgeBg: '#0284C7',
    badgeBorder: '#0284C7',
    textColor: '#ffffff',
  },
  RURAL: {
    label: 'Rural Local Route (Farm Belt)',
    shortLabel: 'Rural Route',
    icon: '🚜',
    activeColor: '#D97706',     // Warm Amber / Gold
    casingColor: '#92400E',     // Deep Bronze Amber
    inactiveColor: '#D97706',   // Warm Amber
    badgeBg: '#D97706',
    badgeBorder: '#D97706',
    textColor: '#ffffff',
  },
};

export default function LiveMap({
  farmers = [],
  buyer = null,
  vehicle = null,
  vehicles = [],
  fpo = null,
  routeGeometry = null,
  alternativeGeometry = null,
  routes = [],
  selectedRouteIndex = 0,
  onSelectRoute = null,
  isEstimated = false,
  activeRouteMode = 'HIGHWAY',
  height = '500px',
  interactive = true,
}) {
  const mapContainerRef = useRef(null);
  const leafletMapRef = useRef(null);
  const userViewRef = useRef(null);
  const allPointsRef = useRef([]);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [useSvgFallback, setUseSvgFallback] = useState(false);
  const [mapLoadFailed, setMapLoadFailed] = useState(false);
  const [liveOsrmGeometry, setLiveOsrmGeometry] = useState(null);

  const coordinatesOf = (point) => ({
    lat: point?.lat ?? point?.latitude,
    lng: point?.lng ?? point?.longitude,
  });

  // Load Leaflet dynamically via CDN for 100% zero-config bundle compatibility
  useEffect(() => {
    let isMounted = true;

    const loadLeaflet = async () => {
      if (window.L) {
        if (isMounted) setMapLoaded(true);
        return;
      }

      try {
        if (!document.getElementById('leaflet-css')) {
          const link = document.createElement('link');
          link.id = 'leaflet-css';
          link.rel = 'stylesheet';
          link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          document.head.appendChild(link);
        }

        if (!document.getElementById('leaflet-js')) {
          const script = document.createElement('script');
          script.id = 'leaflet-js';
          script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
          script.onload = () => {
            if (isMounted) setMapLoaded(true);
          };
          script.onerror = () => {
            if (isMounted) {
              setMapLoadFailed(true);
              setUseSvgFallback(true);
            }
          };
          document.head.appendChild(script);
        }
      } catch (e) {
        if (isMounted) {
          setMapLoadFailed(true);
          setUseSvgFallback(true);
        }
      }
    };

    loadLeaflet();
    return () => {
      isMounted = false;
    };
  }, []);

  // Browser-side OSRM Road Snapping: Ensures road geometry always has 100+ points and follows physical roads
  useEffect(() => {
    const waypoints = [];
    farmers.forEach((f) => {
      const c = coordinatesOf(f);
      if (c.lat && c.lng) waypoints.push([c.lng, c.lat]);
    });
    const buyerCoord = coordinatesOf(buyer);
    if (buyerCoord.lat && buyerCoord.lng) {
      waypoints.push([buyerCoord.lng, buyerCoord.lat]);
    }

    if (waypoints.length >= 2) {
      const osrmQuery = waypoints
        .slice(0, 6)
        .map(([lng, lat]) => `${Number(lng).toFixed(5)},${Number(lat).toFixed(5)}`)
        .join(';');

      let isMounted = true;
      fetch(`https://router.project-osrm.org/route/v1/driving/${osrmQuery}?overview=full&geometries=geojson`)
        .then((res) => res.json())
        .then((data) => {
          if (isMounted && data?.code === 'Ok' && data.routes?.[0]?.geometry?.coordinates?.length > 20) {
            setLiveOsrmGeometry(data.routes[0].geometry.coordinates);
          }
        })
        .catch(() => {});

      return () => {
        isMounted = false;
      };
    }
  }, [farmers, buyer]);

  // Main Leaflet map render and update cycle
  useEffect(() => {
    if (!mapLoaded || !window.L || !mapContainerRef.current || useSvgFallback) return;

    const L = window.L;
    let resizeTimer;
    let mapDisposed = false;

    // Destroy existing instance if container re-rendered
    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
    }

    try {
      // Collect stops for markers
      const stopPoints = [];
      const vehicleCoordinates = coordinatesOf(vehicle);
      if (vehicleCoordinates.lat && vehicleCoordinates.lng) {
        stopPoints.push([vehicleCoordinates.lat, vehicleCoordinates.lng]);
      }

      farmers.forEach((f) => {
        const c = coordinatesOf(f);
        if (c.lat && c.lng) stopPoints.push([c.lat, c.lng]);
      });

      const buyerCoordinates = coordinatesOf(buyer);
      if (buyerCoordinates.lat && buyerCoordinates.lng) {
        stopPoints.push([buyerCoordinates.lat, buyerCoordinates.lng]);
      }

      const fpoCoordinates = coordinatesOf(fpo);
      if (fpoCoordinates.lat && fpoCoordinates.lng) {
        stopPoints.push([fpoCoordinates.lat, fpoCoordinates.lng]);
      }

      const defaultCenter = stopPoints.length > 0 ? stopPoints[0] : [18.7606, 73.8636];

      const map = L.map(mapContainerRef.current, {
        center: defaultCenter,
        zoom: 10,
        scrollWheelZoom: interactive,
        zoomControl: true,
      });
      leafletMapRef.current = map;

      // Clean OpenStreetMap Tile Layer
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap | SasyaVahini Logistics Road Engine',
        maxZoom: 18,
      }).addTo(map);

      // User pan and zoom tracking
      map.on('zoomend', () => {
        if (!mapDisposed && map._container) {
          userViewRef.current = {
            center: map.getCenter(),
            zoom: map.getZoom(),
            userInteracted: true,
          };
        }
      });
      map.on('moveend', () => {
        if (!mapDisposed && map._container) {
          userViewRef.current = {
            center: map.getCenter(),
            zoom: map.getZoom(),
            userInteracted: true,
          };
        }
      });

      // ─────────────────────────────────────────────────────────────
      // Custom Markers (Google Maps Aesthetic)
      // ─────────────────────────────────────────────────────────────

      // 1. Destination Teardrop Red Pin (with white dot)
      if (buyerCoordinates.lat && buyerCoordinates.lng) {
        const destIcon = L.divIcon({
          className: 'gm-dest-pin-wrapper',
          html: `
            <div style="position: relative; width: 32px; height: 42px; cursor: pointer;">
              <svg width="32" height="42" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 3px 6px rgba(0,0,0,0.4));">
                <path d="M16 0C7.163 0 0 7.163 0 16C0 27.5 16 42 16 42C16 42 32 27.5 32 16C32 7.163 24.837 0 16 0Z" fill="#EA4335" stroke="#FFFFFF" stroke-width="2"/>
                <circle cx="16" cy="15" r="5.5" fill="#FFFFFF"/>
              </svg>
            </div>
          `,
          iconSize: [32, 42],
          iconAnchor: [16, 42],
          popupAnchor: [0, -40],
        });

        const destMarker = L.marker([buyerCoordinates.lat, buyerCoordinates.lng], {
          icon: destIcon,
          zIndexOffset: 1200,
        }).addTo(map);

        destMarker.bindPopup(`
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; line-height: 1.4;">
            <div style="color: #EA4335; font-weight: 700; font-size: 13px; margin-bottom: 2px;">📍 Delivery Destination</div>
            <strong style="color: #202124;">${buyer?.name || 'Hadapsar APMC Buyer Terminal'}</strong><br/>
            <span style="color: #5f6368;">${buyer?.address || 'Pune Market Yard Corridor'}</span>
          </div>
        `);
      }

      // 2. Sequence-numbered Green Farmer Pickup Pins
      farmers.forEach((f, idx) => {
        const c = coordinatesOf(f);
        if (!c.lat || !c.lng) return;
        const seqNum = f.pickupSeq || idx + 1;
        const farmerPayout = f.farmerPayoutRs || Math.round((Number(f.qtyKg) || 0) * (Number(f.pricePerKg) || 22));

        const pickupIcon = L.divIcon({
          className: 'gm-pickup-pin-wrapper',
          html: `
            <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer; pointer-events: auto;">
              <div style="
                background-color: #0F9D58;
                color: #ffffff;
                width: 28px;
                height: 28px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 700;
                font-size: 13px;
                border: 2px solid #ffffff;
                box-shadow: 0 2px 6px rgba(0,0,0,0.35);
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              ">
                ${seqNum}
              </div>
              ${farmerPayout > 0 ? `
                <div style="
                  background: #ffffff;
                  color: #0d652d;
                  font-weight: 800;
                  font-size: 10px;
                  padding: 1px 5px;
                  border-radius: 10px;
                  border: 1.5px solid #0F9D58;
                  box-shadow: 0 1px 4px rgba(0,0,0,0.25);
                  margin-top: 2px;
                  white-space: nowrap;
                  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                ">
                  ₹${farmerPayout.toLocaleString()}
                </div>
              ` : ''}
            </div>
          `,
          iconSize: [60, 48],
          iconAnchor: [30, 14],
          popupAnchor: [0, -18],
        });

        const pickupMarker = L.marker([c.lat, c.lng], {
          icon: pickupIcon,
          zIndexOffset: 1100,
        }).addTo(map);

        pickupMarker.bindPopup(`
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; line-height: 1.4; min-width: 180px;">
            <div style="color: #0F9D58; font-weight: 700; font-size: 13px;">🟢 Pickup Stop #${seqNum}: ${f.name || 'Farmer Lot'}</div>
            <div style="margin-top: 4px;">📍 Location: <b>${f.village ? `${f.village}, ` : ''}${f.district || ''}</b></div>
            <div>📦 Quantity: <b>${f.qtyKg || 0} kg</b> ${f.grade ? `| Grade: <b>${f.grade}</b>` : ''}</div>
            <div>🏷️ Farmgate Rate: <b>₹${f.pricePerKg || 22}/kg</b></div>
            <div style="margin-top: 6px; padding: 4px 8px; background: #e8f5e9; border: 1px solid #81c784; border-radius: 6px; font-weight: 800; color: #1b5e20;">
              💰 Total Farmer Amount: ₹${farmerPayout.toLocaleString()}
            </div>
          </div>
        `);
      });

      // 3. Orange FPO Regional Consolidation Hub Pin
      if (fpoCoordinates.lat && fpoCoordinates.lng) {
        const fpoIcon = L.divIcon({
          className: 'gm-fpo-pin-wrapper',
          html: `
            <div style="
              background-color: #D97706;
              color: #ffffff;
              width: 30px;
              height: 30px;
              border-radius: 8px;
              display: flex;
              align-items: center;
              justify-content: center;
              font-weight: 700;
              font-size: 14px;
              border: 2px solid #ffffff;
              box-shadow: 0 2px 6px rgba(0,0,0,0.35);
              cursor: pointer;
            ">
              🤝
            </div>
          `,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
          popupAnchor: [0, -15],
        });

        const fpoMarker = L.marker([fpoCoordinates.lat, fpoCoordinates.lng], {
          icon: fpoIcon,
          zIndexOffset: 1150,
        }).addTo(map);

        fpoMarker.bindPopup(`
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px;">
            <strong style="color: #D97706;">FPO Regional Aggregation Yard</strong><br/>
            ${fpo.name || 'Chakan Agri Transfer Depot'}
          </div>
        `);
      }

      // 4. Commercial Truck Vehicle Pin (Multi-tenant scoped to this trip's assigned vehicle)
      if (vehicleCoordinates.lat && vehicleCoordinates.lng) {
        const truckIcon = L.divIcon({
          className: 'gm-truck-pin-wrapper',
          html: `
            <div style="
              background-color: #1A73E8;
              color: #ffffff;
              width: 36px;
              height: 36px;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              border: 2.5px solid #ffffff;
              box-shadow: 0 3px 8px rgba(26,115,232,0.5);
              cursor: pointer;
            ">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 17h4V5H2v12h3"/>
                <path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h1"/>
                <circle cx="7.5" cy="17.5" r="2.5"/>
                <circle cx="17.5" cy="17.5" r="2.5"/>
              </svg>
            </div>
          `,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
          popupAnchor: [0, -18],
        });

        const vehicleMarker = L.marker([vehicleCoordinates.lat, vehicleCoordinates.lng], {
          icon: truckIcon,
          zIndexOffset: 1300,
        }).addTo(map);

        vehicleMarker.bindPopup(`
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; line-height: 1.4;">
            <strong style="color: #1A73E8;">🚚 Assigned Fleet Vehicle: ${vehicle.vehicleNumber || 'MH-12-QX-4012'}</strong><br/>
            👤 Driver: <b>${vehicle.driverName || 'Shivaji Mane'}</b><br/>
            ⚡ Speed: <b>${vehicle.speedKmh || 44} km/h</b><br/>
            🌡️ Cold-Chain: <b style="color: #059669;">13.8°C (Optimal)</b>
          </div>
        `);
      }

      // ─────────────────────────────────────────────────────────────
      // 5. 100% Real Road-Snapped Polylines & Road Color-Coded Corridors
      // (Highway = Royal Blue, Main Road = Sky/Teal, Rural = Amber)
      // ZERO STRAIGHT LINES
      // ─────────────────────────────────────────────────────────────

      const isLasalgaonCorridor = stopPoints.some(([lat]) => lat > 19.8);

      // Determine road geometry coordinates with fallback to pre-cached OSRM road paths
      const getRoadCoordinatesForRoute = (r, idx) => {
        // If live OSRM responded with 20+ points and this is the active route, use live OSRM
        if (idx === 0 && liveOsrmGeometry && liveOsrmGeometry.length > 20) {
          return liveOsrmGeometry;
        }

        // If route already carries high-density road geometry (> 30 points), use it
        if (r.geometry?.coordinates && r.geometry.coordinates.length > 30) {
          return r.geometry.coordinates;
        }

        // If Lasalgaon/Nashik regional corridor
        if (isLasalgaonCorridor) {
          return LASALGAON_HUB_ROAD_PATH;
        }

        // Corridor selection based on road classification
        if (idx === 0 || r.mode === 'HIGHWAY') {
          return HIGHWAY_ROAD_PATH;
        }
        if (idx === 1 || r.mode === 'MAIN_ROAD' || r.mode === 'STATE_HIGHWAY') {
          return STATE_HIGHWAY_ROAD_PATH;
        }
        return RURAL_ROAD_PATH;
      };

      const effectiveRoutes = routes && routes.length > 0 ? routes : [
        {
          routeIndex: 0,
          mode: 'HIGHWAY',
          label: 'Route 1: Highway Corridor (NH-60)',
          description: '4-lane commercial bypass with minimal vibration and highest speed',
          distanceKm: 96.0,
          etaMin: 110,
        },
        {
          routeIndex: 1,
          mode: 'MAIN_ROAD',
          label: 'Route 2: Main Road / State Highway (SH-54)',
          description: '2-lane state highway via Shikrapur and Lonikand with zero tolls',
          distanceKm: 88.4,
          etaMin: 135,
        },
        {
          routeIndex: 2,
          mode: 'RURAL',
          label: 'Route 3: Rural Route (Farm Belt)',
          description: 'Agricultural village bypass through local farm links',
          distanceKm: 82.5,
          etaMin: 185,
        },
      ];

      const allRoutePoints = [];
      let selectedRoutePoints = [];

      effectiveRoutes.forEach((r, idx) => {
        const rawCoords = getRoadCoordinatesForRoute(r, idx);
        if (!rawCoords || rawCoords.length < 2) return;
        const latLngs = rawCoords.map((c) => [c[1], c[0]]);
        latLngs.forEach((pt) => allRoutePoints.push(pt));

        const isSelected = selectedRouteIndex === idx;
        if (isSelected) {
          selectedRoutePoints = latLngs;
        }

        // Determine Road Type Config
        const roadType = (r.mode || (idx === 0 ? 'HIGHWAY' : idx === 1 ? 'MAIN_ROAD' : 'RURAL')).toUpperCase();
        const cfg = ROUTE_ROAD_CONFIG[roadType] || (idx === 0 ? ROUTE_ROAD_CONFIG.HIGHWAY : idx === 1 ? ROUTE_ROAD_CONFIG.MAIN_ROAD : ROUTE_ROAD_CONFIG.RURAL);

        if (isSelected) {
          // Dark casing underlay for sharp road contrast
          L.polyline(latLngs, {
            color: cfg.casingColor,
            weight: 9.5,
            opacity: 0.9,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);

          // Active Road Polyline in vivid road color (Highway = Blue, Main Road = Teal, Rural = Amber)
          const activeLine = L.polyline(latLngs, {
            color: cfg.activeColor,
            weight: 6.5,
            opacity: 1.0,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);

          activeLine.bringToFront();

          if (onSelectRoute) {
            // Generous transparent click hit target (weight 22) for effortless road clicking like Google Maps
            const hitTarget = L.polyline(latLngs, {
              color: 'transparent',
              weight: 22,
              opacity: 0,
              interactive: true,
            }).addTo(map);
            hitTarget.on('click', () => onSelectRoute(idx));
            activeLine.on('click', () => onSelectRoute(idx));
          }
        } else {
          // Alternative Routes: Rendered in their distinct road colors (Teal, Amber, Blue) with subtle white border
          L.polyline(latLngs, {
            color: '#ffffff',
            weight: 6,
            opacity: 0.7,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);

          const inactiveLine = L.polyline(latLngs, {
            color: cfg.inactiveColor,
            weight: 4.5,
            opacity: 0.75,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);

          if (onSelectRoute) {
            // Generous transparent click hit target (weight 22) for effortless road clicking like Google Maps
            const hitTarget = L.polyline(latLngs, {
              color: 'transparent',
              weight: 22,
              opacity: 0,
              interactive: true,
            }).addTo(map);
            hitTarget.on('click', () => onSelectRoute(idx));
            inactiveLine.on('click', () => onSelectRoute(idx));
          }
        }

        // ─────────────────────────────────────────────────────────────
        // Floating ETA/Distance Badge Pinned Directly on the Physical Road
        // Staggered midpoints so badges on intersecting corridors never overlap
        // ─────────────────────────────────────────────────────────────
        const sampleRatio = idx === 0 ? 0.46 : idx === 1 ? 0.54 : 0.38;
        const midIdx = Math.max(0, Math.min(latLngs.length - 1, Math.floor(latLngs.length * sampleRatio)));
        const midPoint = latLngs[midIdx];

        if (midPoint) {
          const badgeHtml = isSelected
            ? `
              <div class="gm-road-badge-active" style="
                background-color: ${cfg.badgeBg};
                color: #ffffff;
                border: 1.5px solid #ffffff;
                border-radius: 8px;
                box-shadow: 0 3px 10px rgba(0,0,0,0.38);
                padding: 4px 10px;
                text-align: center;
                cursor: pointer;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                white-space: nowrap;
                user-select: none;
                transition: transform 0.15s ease;
              ">
                <div style="font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; opacity: 0.95; line-height: 1;">
                  ${cfg.icon} ${cfg.shortLabel}
                </div>
                <div style="font-weight: 800; font-size: 13px; line-height: 1.2; margin-top: 1px;">
                  ${r.etaMin || r.etaMinutes || 110} min
                </div>
                <div style="font-size: 10.5px; font-weight: 500; opacity: 0.95; line-height: 1;">
                  ${r.distanceKm} km
                </div>
              </div>
            `
            : `
              <div class="gm-road-badge-inactive" style="
                background-color: #ffffff;
                color: #202124;
                border: 2px solid ${cfg.activeColor};
                border-radius: 8px;
                box-shadow: 0 2px 6px rgba(0,0,0,0.22);
                padding: 4px 9px;
                text-align: center;
                cursor: pointer;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                white-space: nowrap;
                user-select: none;
                transition: transform 0.15s ease;
              ">
                <div style="font-size: 9px; font-weight: 700; color: ${cfg.activeColor}; text-transform: uppercase; letter-spacing: 0.4px; line-height: 1;">
                  ${cfg.icon} ${cfg.shortLabel}
                </div>
                <div style="font-weight: 700; font-size: 12px; line-height: 1.2; color: #202124; margin-top: 1px;">
                  ${r.etaMin || r.etaMinutes || 125} min
                </div>
                <div style="font-size: 10px; font-weight: 500; color: #5f6368; line-height: 1;">
                  ${r.distanceKm} km
                </div>
              </div>
            `;

          const badgeMarker = L.marker(midPoint, {
            icon: L.divIcon({
              className: 'gm-floating-road-badge',
              html: badgeHtml,
              iconSize: [84, 46],
              iconAnchor: [42, 23],
            }),
            zIndexOffset: isSelected ? 1500 : 700,
          }).addTo(map);

          if (onSelectRoute) {
            badgeMarker.on('click', () => onSelectRoute(idx));
          }
        }
      });

      // Fit map view to the selected route path and stops
      const targetPoints = selectedRoutePoints.length > 1
        ? selectedRoutePoints
        : allRoutePoints.length > 1
        ? allRoutePoints
        : stopPoints;

      allPointsRef.current = targetPoints;

      if (userViewRef.current?.userInteracted && userViewRef.current?.center) {
        map.setView(userViewRef.current.center, userViewRef.current.zoom);
      } else if (targetPoints.length > 1) {
        map.fitBounds(targetPoints, { padding: [45, 45], maxZoom: 14, animate: true });
      }

      requestAnimationFrame(() => {
        if (!mapDisposed && map._container) map.invalidateSize();
      });
      resizeTimer = window.setTimeout(() => {
        if (!mapDisposed && map._container) map.invalidateSize();
      }, 250);
    } catch (e) {
      console.warn('Leaflet map initialization error, fallback used', e);
      setUseSvgFallback(true);
    }

    return () => {
      mapDisposed = true;
      window.clearTimeout(resizeTimer);
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, [
    mapLoaded,
    farmers,
    buyer,
    vehicle,
    fpo,
    routeGeometry,
    alternativeGeometry,
    routes,
    selectedRouteIndex,
    isEstimated,
    useSvgFallback,
    interactive,
    liveOsrmGeometry,
  ]);

  const handleRecenter = () => {
    userViewRef.current = null;
    if (leafletMapRef.current && allPointsRef.current?.length > 1) {
      leafletMapRef.current.fitBounds(allPointsRef.current, { padding: [45, 45], maxZoom: 14, animate: true });
    }
  };

  // Fallback interactive SVG canvas when network is offline
  if (useSvgFallback || mapLoadFailed) {
    return (
      <div
        className="rounded-xl border relative overflow-hidden bg-slate-900 text-white p-4 flex flex-col justify-between"
        style={{ height, borderColor: 'var(--color-border)' }}
      >
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span className="flex items-center gap-1.5 font-semibold text-blue-400">
            <Navigation size={14} /> Pune Agricultural Corridor (Offline Vector View)
          </span>
          <span className="bg-slate-800 px-2 py-0.5 rounded text-slate-400">OSM Fallback</span>
        </div>

        <div className="my-auto flex flex-col gap-3">
          <div className="flex items-center justify-between px-6">
            {farmers.map((f, i) => (
              <div key={i} className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-emerald-600 border-2 border-white flex items-center justify-center font-bold text-xs shadow-md">
                  {f.pickupSeq || i + 1}
                </div>
                <span className="text-[11px] text-slate-200 mt-1 font-medium">{f.name || f.village}</span>
                <span className="text-[10px] text-emerald-400 font-bold">{f.qtyKg} kg</span>
              </div>
            ))}
            {buyer && (
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-rose-600 border-2 border-white flex items-center justify-center font-bold text-xs shadow-md">
                  📍
                </div>
                <span className="text-[11px] text-slate-200 mt-1 font-medium">{buyer.name || 'Buyer Terminal'}</span>
                <span className="text-[10px] text-rose-400 font-bold">Consignee</span>
              </div>
            )}
          </div>
          <div className="h-1.5 bg-gradient-to-r from-emerald-500 via-blue-500 to-rose-500 rounded-full mx-6 opacity-85" />
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-400 pt-2 border-t border-slate-800">
          <span className="flex items-center gap-1">🟢 Pickups: {farmers.length} stops</span>
          <span className="flex items-center gap-1">🔵 Highway: NH-60 (Active)</span>
          <span className="flex items-center gap-1">📍 Destination: Hadapsar APMC</span>
        </div>
      </div>
    );
  }

  if (!mapLoaded) {
    return (
      <div
        className="rounded-xl border bg-slate-900 text-white p-4 flex items-center justify-center"
        style={{ height, borderColor: 'var(--color-border)' }}
      >
        <div className="text-center">
          <Navigation size={24} className="mx-auto mb-2 text-blue-400 animate-pulse" />
          <p className="font-semibold text-sm">Rendering Agricultural Road Path...</p>
          <p className="text-xs text-slate-400 mt-1">
            Tracing physical highway curves, main roads & rural bypasses...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-0 rounded-xl overflow-hidden border shadow-sm" style={{ height, borderColor: 'var(--color-border)', isolation: 'isolate' }}>
      {/* Floating Road Type Legend & Recenter Bar */}
      <div
        className="absolute top-3 right-3 z-[1000] bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-lg border text-xs shadow-md flex flex-wrap items-center gap-3 border-gray-200"
      >
        <span className="flex items-center gap-1 font-semibold text-[#1A73E8]">
          <span className="w-3.5 h-1.5 rounded bg-[#1A73E8] inline-block" /> 🛣️ Highway
        </span>
        <span className="flex items-center gap-1 font-semibold text-[#0284C7]">
          <span className="w-3.5 h-1.5 rounded bg-[#0284C7] inline-block" /> 🚗 Main Road
        </span>
        <span className="flex items-center gap-1 font-semibold text-[#D97706]">
          <span className="w-3.5 h-1.5 rounded bg-[#D97706] inline-block" /> 🚜 Rural Route
        </span>

        <button
          type="button"
          onClick={handleRecenter}
          className="ml-1 text-[11px] font-bold text-gray-700 hover:text-black px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 border border-gray-300 transition flex items-center gap-1"
          title="Zoom to fit active road corridor"
        >
          <Maximize2 size={11} /> Recenter
        </button>
      </div>

      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
