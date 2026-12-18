import L from 'leaflet';

export const POI_COLORS = {
  restaurant: '#06B6D4',
  stay: '#7C3AED',
};

export function makeDotIcon(color, size = 10) {
  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;background:${color};border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.25);"></div>`,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function makeNumberIcon(day) {
  return L.divIcon({
    html: `<div style="width:28px;height:28px;background:#4F46E5;border-radius:50%;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(79,70,229,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;font-family:system-ui;">${day}</div>`,
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export function scatter(lat, lng, index) {
  const angle = (index * 137.5 * Math.PI) / 180;
  const radius = 0.008 + (index % 3) * 0.006;
  return { lat: lat + Math.cos(angle) * radius, lng: lng + Math.sin(angle) * radius };
}
