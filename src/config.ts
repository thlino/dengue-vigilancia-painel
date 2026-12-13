export const CIDADE_CENTRO = { lat: -21.8885, lng: -51.844 };
export const CIDADE_RAIO_GRAUS = 0.08;

export function isWithinCityRadius(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) {
    return false;
  }
  const dLat = lat - CIDADE_CENTRO.lat;
  const dLng = lng - CIDADE_CENTRO.lng;
  return Math.hypot(dLat, dLng) <= CIDADE_RAIO_GRAUS;
}
