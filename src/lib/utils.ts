import { GpsMeta } from '../types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function haptic(ms = 12): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore on unsupported devices
  }
}

export function todayISO(): string {
  // Returns YYYY-MM-DD in IST (UTC+05:30)
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60000);
  return ist.toISOString().slice(0, 10);
}

export function nowISTFormatted(dateObj = new Date()): {
  dateStr: string;
  dayStr: string;
  timeStr: string;
  full: string;
} {
  try {
    const dateStr = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dateObj);
    const dayStr = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
    }).format(dateObj);
    const timeStr = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(dateObj);
    return { dateStr, dayStr, timeStr: `${timeStr} IST`, full: `${dayStr}, ${dateStr} • ${timeStr} IST` };
  } catch {
    const s = dateObj.toLocaleString();
    return { dateStr: s, dayStr: '', timeStr: '', full: s };
  }
}

export function formatShortTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatShortDate(iso: string): string {
  try {
    const d = iso.length === 10 ? new Date(`${iso}T12:00:00+05:30`) : new Date(iso);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
    }).format(d);
  } catch {
    return iso;
  }
}

export function isoDateKeyIST(iso: string): string {
  try {
    const d = iso.length === 10 ? new Date(`${iso}T12:00:00+05:30`) : new Date(iso);
    if (isNaN(d.getTime())) return iso.slice(0, 10);
    return new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatChatDateDivider(iso: string): string {
  const key = isoDateKeyIST(iso);
  const todayKey = todayISO();
  if (key === todayKey) return 'Today';
  const yesterdayKey = new Date(Date.now() + 330 * 60000 - 86400000).toISOString().slice(0, 10);
  if (key === yesterdayKey) return 'Yesterday';
  try {
    const d = new Date(`${key}T12:00:00+05:30`);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return key;
  }
}

export function formatChatInboxStamp(iso: string): string {
  const key = isoDateKeyIST(iso);
  const todayKey = todayISO();
  if (key === todayKey) return formatShortTime(iso);
  const yesterdayKey = new Date(Date.now() + 330 * 60000 - 86400000).toISOString().slice(0, 10);
  if (key === yesterdayKey) return 'Yesterday';
  try {
    const d = new Date(`${key}T12:00:00+05:30`);
    const sameYear = key.slice(0, 4) === todayKey.slice(0, 4);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    }).format(d);
  } catch {
    return key;
  }
}

export function isDueToday(dueDate: string): boolean {
  if (!dueDate) return false;
  return dueDate.slice(0, 10) === todayISO();
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');
}

let webpSupportedCache: boolean | null = null;
function getOptimalImageMime(): 'image/webp' | 'image/jpeg' {
  if (webpSupportedCache !== null) return webpSupportedCache ? 'image/webp' : 'image/jpeg';
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    webpSupportedCache = c.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  } catch {
    webpSupportedCache = false;
  }
  return webpSupportedCache ? 'image/webp' : 'image/jpeg';
}

function encodeCanvasOptimal(canvas: HTMLCanvasElement, startQuality = 0.78, targetKB = 160): { dataUrl: string; sizeKB: number } {
  const mime = getOptimalImageMime();
  let quality = startQuality;
  let dataUrl = canvas.toDataURL(mime, quality);
  let sizeKB = Math.round((dataUrl.length * 0.75) / 1024);
  while (sizeKB > targetKB && quality > 0.36) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL(mime, quality);
    sizeKB = Math.round((dataUrl.length * 0.75) / 1024);
  }
  return { dataUrl, sizeKB };
}

/**
 * Compress any image File/Blob/DataURL client-side via Canvas.
 * Uses WebP (with automatic JPEG fallback) and caps at 1080px / ~160 KB for fast 4G loads.
 */
export async function compressImage(
  source: File | Blob | string,
  maxDim = 1080,
  targetKB = 160
): Promise<{ dataUrl: string; sizeKB: number; width: number; height: number }> {
  let srcUrl = '';
  let revoke = false;
  if (typeof source === 'string') {
    srcUrl = source;
  } else {
    srcUrl = URL.createObjectURL(source);
    revoke = true;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = srcUrl;
    });

    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const { dataUrl, sizeKB } = encodeCanvasOptimal(canvas, 0.78, targetKB);
    return { dataUrl, sizeKB, width, height };
  } finally {
    if (revoke) URL.revokeObjectURL(srcUrl);
  }
}

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resolve real GPS coordinates + reverse geocode (OpenStreetMap Nominatim or Google Geocoding fallback).
 * Cleanly falls back to cached/default centre coordinates when offline or permission denied.
 */
export async function fetchGpsMetadata(fallbackCentre = 'Near Vasind Railway Station, Thane, Maharashtra'): Promise<GpsMeta> {
  const nowIso = new Date().toISOString();
  const fallback: GpsMeta = {
    lat: 19.406342,
    lng: 73.268115,
    stationName: fallbackCentre,
    address: 'Navjeevan Lokvikas Sanstha Training Centre, Vasind, Shahapur, Thane 421601',
    capturedAt: nowIso,
    isLiveGps: false,
  };

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return fallback;
  }

  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 6500,
        maximumAge: 30000,
      });
    });

    const lat = Number(pos.coords.latitude.toFixed(6));
    const lng = Number(pos.coords.longitude.toFixed(6));
    let stationName = fallbackCentre;
    let address = `Lat ${lat}, Lng ${lng}`;

    try {
      const gKey = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY;
      if (gKey) {
        const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${gKey}`);
        if (res.ok) {
          const data = await res.json();
          const top = data.results?.[0];
          if (top?.formatted_address) {
            address = top.formatted_address;
            stationName = top.address_components?.[0]?.long_name
              ? `${top.address_components[0].long_name}, ${top.address_components?.[1]?.long_name || ''}`.replace(/,\s*$/, '')
              : top.formatted_address.split(',').slice(0, 3).join(', ');
          }
        }
      } else {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
          { headers: { Accept: 'application/json' } }
        );
        if (res.ok) {
          const data = await res.json();
          const a = data.address || {};
          // Build exact place line (building/house/road/neighbourhood/suburb/town/postcode)
          const exactParts = [
            a.building || a.amenity || a.shop || a.office || a.college || a.school || a.house_number,
            a.road || a.street || a.pedestrian,
            a.neighbourhood || a.suburb || a.locality || a.residential,
            a.village || a.town || a.city || a.county,
            a.state,
            a.postcode,
          ].filter(Boolean);
          if (exactParts.length > 0) {
            address = exactParts.join(', ');
          } else if (data.display_name) {
            address = data.display_name.split(',').slice(0, 6).join(', ');
          }
          const nearLandmark = a.railway || a.station || a.suburb || a.neighbourhood || a.village || a.town || a.city || '';
          const city = a.city || a.county || a.state_district || '';
          if (nearLandmark) {
            stationName = `Near ${nearLandmark}${city && city !== nearLandmark ? `, ${city}` : ''}`;
          } else {
            stationName = fallbackCentre;
          }
        }
      }
    } catch {
      // keep raw coordinates if offline during reverse geocode
    }

    return {
      lat,
      lng,
      stationName,
      address,
      capturedAt: nowIso,
      isLiveGps: true,
    };
  } catch {
    return fallback;
  }
}

/**
 * Permanently burn GCam / GPS Map Camera style card onto bottom of photo canvas.
 */
export async function stampGpsWatermark(
  sourceCanvasOrImg: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  gps: GpsMeta,
  studentName: string,
  batchName: string,
  modeLabel?: string
): Promise<{ dataUrl: string; sizeKB: number }> {
  const srcW =
    sourceCanvasOrImg instanceof HTMLVideoElement
      ? sourceCanvasOrImg.videoWidth || 720
      : sourceCanvasOrImg.width || 720;
  const srcH =
    sourceCanvasOrImg instanceof HTMLVideoElement
      ? sourceCanvasOrImg.videoHeight || 960
      : sourceCanvasOrImg.height || 960;

  const maxDim = 1080;
  let w = srcW;
  let h = srcH;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(sourceCanvasOrImg, 0, 0, w, h);

  // Subtle dark bottom scrim + sleek GPS Map Card
  const pad = Math.round(w * 0.032);
  const cardH = Math.max(138, Math.round(w * 0.24));
  const cardY = h - cardH - pad;
  const cardW = w - pad * 2;
  const r = Math.round(cardH * 0.14);

  // Draw rounded card background
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pad + r, cardY);
  ctx.arcTo(pad + cardW, cardY, pad + cardW, cardY + cardH, r);
  ctx.arcTo(pad + cardW, cardY + cardH, pad, cardY + cardH, r);
  ctx.arcTo(pad, cardY + cardH, pad, cardY, r);
  ctx.arcTo(pad, cardY, pad + cardW, cardY, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(7, 7, 11, 0.84)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.55)';
  ctx.stroke();
  ctx.restore();

  // Mini Map Tile box on left side of watermark card
  const mapSize = cardH - 28;
  const mapX = pad + 14;
  const mapY = cardY + 14;
  ctx.save();
  ctx.fillStyle = '#141923';
  ctx.fillRect(mapX, mapY, mapSize, mapSize);
  // Subtle grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(mapX + (mapSize * i) / 4, mapY);
    ctx.lineTo(mapX + (mapSize * i) / 4, mapY + mapSize);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mapX, mapY + (mapSize * i) / 4);
    ctx.lineTo(mapX + mapSize, mapY + (mapSize * i) / 4);
    ctx.stroke();
  }
  // Gradient pin
  const cx = mapX + mapSize / 2;
  const cy = mapY + mapSize / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(10, mapSize * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(236, 72, 153, 0.28)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(5, mapSize * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = '#EC4899';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Text Content
  const tx = mapX + mapSize + 16;
  const maxTextW = cardW - (tx - pad) - 16;
  const ist = nowISTFormatted(new Date(gps.capturedAt));

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 ${Math.max(12, Math.round(cardH * 0.1))}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `NLS ${modeLabel ? modeLabel.toUpperCase() : 'VERIFIED'} • ${batchName.toUpperCase()}`,
    tx,
    cardY + 12,
    maxTextW
  );

  // Exact full place address line
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.max(13, Math.round(cardH * 0.12))}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(gps.address || gps.stationName, tx, cardY + Math.round(cardH * 0.25), maxTextW);

  // Landmark / Nearest Station line
  ctx.fillStyle = '#FCD34D';
  ctx.font = `600 ${Math.max(11, Math.round(cardH * 0.1))}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(gps.stationName, tx, cardY + Math.round(cardH * 0.42), maxTextW);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = `500 ${Math.max(10.5, Math.round(cardH * 0.092))}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `Lat ${gps.lat.toFixed(6)}  •  Lng ${gps.lng.toFixed(6)}`,
    tx,
    cardY + Math.round(cardH * 0.57),
    maxTextW
  );

  ctx.fillStyle = '#A1A1AA';
  ctx.font = `500 ${Math.max(10, Math.round(cardH * 0.09))}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(ist.full, tx, cardY + Math.round(cardH * 0.71), maxTextW);

  ctx.fillStyle = '#A78BFA';
  ctx.font = `600 ${Math.max(11, Math.round(cardH * 0.095))}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `Student: ${studentName}  ${gps.isLiveGps ? '• LIVE GPS' : '• GPS UNAVAILABLE'}`,
    tx,
    cardY + Math.round(cardH * 0.84),
    maxTextW
  );

  // Compress to WebP (with JPEG fallback) under 165 KB
  return encodeCanvasOptimal(canvas, 0.8, 165);
}

export function buildWhatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
