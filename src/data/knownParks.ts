/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Standard reference coordinates for major NYC Parks used as geographic fallbacks
 * when individual permit or event records omit coordinate pairs.
 */
export const KNOWN_PARK_COORDS: Record<string, { lat: number; lng: number }> = {
  'belvedere castle': { lat: 40.7794, lng: -73.9691 },
  'central park': { lat: 40.7829, lng: -73.9654 },
  'prospect park': { lat: 40.6602, lng: -73.969 },
  'van cortlandt park': { lat: 40.8972, lng: -73.8861 },
  'pelham bay park': { lat: 40.8673, lng: -73.8065 },
  'flushing meadows corona park': { lat: 40.74, lng: -73.8407 },
  'forest park': { lat: 40.7016, lng: -73.8543 },
  'alley pond park': { lat: 40.7453, lng: -73.743 },
  'kissena park': { lat: 40.7484, lng: -73.8066 },
  'astoria park': { lat: 40.7785, lng: -73.923 },
  'highland park': { lat: 40.6869, lng: -73.8878 },
  'crotona park': { lat: 40.8396, lng: -73.8955 },
  'silver lake park': { lat: 40.6256, lng: -74.0933 },
  'clove lakes park': { lat: 40.6186, lng: -74.1112 },
  'inwood hill park': { lat: 40.8712, lng: -73.9255 },
  'washington square park': { lat: 40.7308, lng: -73.9973 },
  'riverside park': { lat: 40.8012, lng: -73.9721 },
  'marine park': { lat: 40.6061, lng: -73.9327 },
  'cunningham park': { lat: 40.7366, lng: -73.7689 },
  'mill pond park': { lat: 40.8226, lng: -73.9296 },
  'queensbridge park': { lat: 40.7565, lng: -73.949 },
  "hunter's point south park": { lat: 40.7421, lng: -73.9612 },
  'jackie robinson park': { lat: 40.8242, lng: -73.9422 },
  'fort tryon park': { lat: 40.8626, lng: -73.9313 },
  'soundview park': { lat: 40.8186, lng: -73.8706 },
  'bryant park': { lat: 40.7536, lng: -73.9832 },
  'mccarren park': { lat: 40.7204, lng: -73.9514 },
  'ridgewood reservoir': { lat: 40.6889, lng: -73.8886 },
  'floyd bennett field': { lat: 40.5914, lng: -73.8906 },
  'mount loretto': { lat: 40.5067, lng: -74.2122 },
  'brookfield park': { lat: 40.5567, lng: -74.1653 },
  'midtown greenway': { lat: 40.7586, lng: -73.9585 },
};

/**
 * Known major NYC park directory slugs on nycgovparks.org.
 * Maps park name fragments to official URL slugs (e.g. /parks/<slug>/events).
 */
export const KNOWN_PARKS: Record<string, string> = {
  'central park': 'central-park',
  'prospect park': 'prospect-park',
  'van cortlandt': 'van-cortlandt-park',
  'pelham bay': 'pelham-bay-park',
  'flushing meadows': 'flushing-meadows-corona-park',
  'riverside park': 'riverside-park',
  'inwood hill': 'inwood-hill-park',
  'forest park': 'forest-park',
  'highbridge': 'highbridge-park',
  'fort tryon': 'fort-tryon-park',
  'carl schurz': 'carl-schurz-park',
  'washington square': 'washington-square-park',
  'astoria park': 'astoria-park',
  'mccarren park': 'mccarren-park',
  'wave hill': 'wave-hill',
  'snug harbor': 'snug-harbor-cultural-center-and-botanical-garden',
  'alyssa park': 'alyssa-park',
  'alyssa': 'alyssa-park',
  'harris park': 'harris-park',
  "st. mary's": 'st-marys-park',
  'st marys': 'st-marys-park',
  'crotona park': 'crotona-park',
  'soundview park': 'soundview-park',
  'marine park': 'marine-park',
  'cunningham park': 'cunningham-park',
  'alley pond': 'alley-pond-park',
  'kissena park': 'kissena-park',
  'silver lake park': 'silver-lake-park',
  'clove lakes park': 'clove-lakes-park',
  'morningside park': 'morningside-park',
  'bryant park': 'bryant-park',
};
