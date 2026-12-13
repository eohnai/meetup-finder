// Converts between SVY21, Singapore's map grid, and WGS84 latitude and
// longitude. SVY21 is a Transverse Mercator projection on the WGS84
// ellipsoid. The constants match the .prj file that comes with LTA's
// TrainStation shapefile. The series formulas are the ones Singapore Land
// Authority publishes, as written in github.com/cgcai/SVY21.

const a = 6378137; // semi-major axis, metres
const f = 1 / 298.257223563; // flattening
const originLat = 1.366666666666667; // degrees
const originLng = 103.8333333333333; // degrees (central meridian)
const falseNorthing = 38744.572; // metres
const falseEasting = 28001.642; // metres
const k = 1.0; // scale factor

const b = a * (1 - f);
const e2 = 2 * f - f * f;
const e4 = e2 * e2;
const e6 = e4 * e2;
const A0 = 1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256;
const A2 = (3 / 8) * (e2 + e4 / 4 + (15 * e6) / 128);
const A4 = (15 / 256) * (e4 + (3 * e6) / 4);
const A6 = (35 * e6) / 3072;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Meridian distance from the equator to a latitude (degrees). */
function meridian(latDeg: number): number {
  const lat = rad(latDeg);
  return a * (A0 * lat - A2 * Math.sin(2 * lat) + A4 * Math.sin(4 * lat) - A6 * Math.sin(6 * lat));
}
/** Radius of curvature in the meridian. */
const rho = (sin2: number) => (a * (1 - e2)) / Math.pow(1 - e2 * sin2, 1.5);
/** Radius of curvature in the prime vertical. */
const nu = (sin2: number) => a / Math.sqrt(1 - e2 * sin2);

export interface LatLng {
  lat: number;
  lng: number;
}
export interface Svy21 {
  /** Northing in metres. */
  n: number;
  /** Easting in metres. */
  e: number;
}

/** SVY21 northing and easting (metres) to WGS84 latitude and longitude (degrees). */
export function svy21ToLatLng(northing: number, easting: number): LatLng {
  const nPrime = northing - falseNorthing;
  const mPrime = meridian(originLat) + nPrime / k;

  const n = (a - b) / (a + b);
  const n2 = n * n;
  const n3 = n2 * n;
  const n4 = n2 * n2;
  const G = a * (1 - n) * (1 - n2) * (1 + (9 * n2) / 4 + (225 * n4) / 64) * (Math.PI / 180);
  const sigma = (mPrime * Math.PI) / (180 * G);

  // Footpoint latitude: the latitude whose meridian distance is mPrime.
  const latPrime =
    sigma +
    ((3 * n) / 2 - (27 * n3) / 32) * Math.sin(2 * sigma) +
    ((21 * n2) / 16 - (55 * n4) / 32) * Math.sin(4 * sigma) +
    ((151 * n3) / 96) * Math.sin(6 * sigma) +
    ((1097 * n4) / 512) * Math.sin(8 * sigma);

  const sinLat = Math.sin(latPrime);
  const sin2 = sinLat * sinLat;
  const rhoP = rho(sin2);
  const nuP = nu(sin2);
  const psi = nuP / rhoP;
  const psi2 = psi * psi;
  const psi3 = psi2 * psi;
  const psi4 = psi3 * psi;
  const secLat = 1 / Math.cos(latPrime);
  const t = Math.tan(latPrime);
  const t2 = t * t;
  const t4 = t2 * t2;
  const t6 = t4 * t2;

  const ePrime = easting - falseEasting;
  const x = ePrime / (k * nuP);
  const x2 = x * x;
  const x3 = x2 * x;
  const x5 = x3 * x2;
  const x7 = x5 * x2;

  const latFactor = t / (k * rhoP);
  const lat1 = latFactor * ((ePrime * x) / 2);
  const lat2 = latFactor * ((ePrime * x3) / 24) * (-4 * psi2 + 9 * psi * (1 - t2) + 12 * t2);
  const lat3 =
    latFactor *
    ((ePrime * x5) / 720) *
    (8 * psi4 * (11 - 24 * t2) -
      12 * psi3 * (21 - 71 * t2) +
      15 * psi2 * (15 - 98 * t2 + 15 * t4) +
      180 * psi * (5 * t2 - 3 * t4) +
      360 * t4);
  const lat4 = latFactor * ((ePrime * x7) / 40320) * (1385 - 3633 * t2 + 4095 * t4 + 1575 * t6);
  const lat = latPrime - lat1 + lat2 - lat3 + lat4;

  const lng1 = x * secLat;
  const lng2 = ((x3 * secLat) / 6) * (psi + 2 * t2);
  const lng3 =
    ((x5 * secLat) / 120) * (-4 * psi3 * (1 - 6 * t2) + psi2 * (9 - 68 * t2) + 72 * psi * t2 + 24 * t4);
  const lng4 = ((x7 * secLat) / 5040) * (61 + 662 * t2 + 1320 * t4 + 720 * t6);
  const lng = rad(originLng) + lng1 - lng2 + lng3 - lng4;

  return { lat: deg(lat), lng: deg(lng) };
}

/** WGS84 latitude and longitude (degrees) to SVY21 northing and easting (metres). */
export function latLngToSvy21(latDeg: number, lngDeg: number): Svy21 {
  const lat = rad(latDeg);
  const sinLat = Math.sin(lat);
  const sin2 = sinLat * sinLat;
  const cos = Math.cos(lat);
  const cos2 = cos * cos;
  const cos3 = cos2 * cos;
  const cos4 = cos3 * cos;
  const cos5 = cos4 * cos;
  const cos6 = cos5 * cos;
  const cos7 = cos6 * cos;
  const rhoL = rho(sin2);
  const nuL = nu(sin2);
  const psi = nuL / rhoL;
  const psi2 = psi * psi;
  const psi3 = psi2 * psi;
  const psi4 = psi3 * psi;
  const t = Math.tan(lat);
  const t2 = t * t;
  const t4 = t2 * t2;
  const t6 = t4 * t2;
  const w = rad(lngDeg - originLng);
  const w2 = w * w;
  const w4 = w2 * w2;
  const w6 = w4 * w2;
  const w8 = w6 * w2;

  const m = meridian(latDeg);
  const m0 = meridian(originLat);
  const n1 = (w2 / 2) * nuL * sinLat * cos;
  const n2 = (w4 / 24) * nuL * sinLat * cos3 * (4 * psi2 + psi - t2);
  const n3 =
    (w6 / 720) *
    nuL *
    sinLat *
    cos5 *
    (8 * psi4 * (11 - 24 * t2) - 28 * psi3 * (1 - 6 * t2) + psi2 * (1 - 32 * t2) - psi * 2 * t2 + t4);
  const n4 = (w8 / 40320) * nuL * sinLat * cos7 * (1385 - 3111 * t2 + 543 * t4 - t6);
  const northing = falseNorthing + k * (m - m0 + n1 + n2 + n3 + n4);

  const e1 = (w2 / 6) * cos2 * (psi - t2);
  const e2t = (w4 / 120) * cos4 * (4 * psi3 * (1 - 6 * t2) + psi2 * (1 + 8 * t2) - psi * 2 * t2 + t4);
  const e3 = (w6 / 5040) * cos6 * (61 - 479 * t2 + 179 * t4 - t6);
  const easting = falseEasting + k * nuL * w * cos * (1 + e1 + e2t + e3);

  return { n: northing, e: easting };
}
