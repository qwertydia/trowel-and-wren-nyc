/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface KnownGardenInfo {
  volunteerUrl: string;
  websiteUrl: string;
}

/**
 * Curated directory for established community gardens and historic green spaces.
 * Maps GreenThumb parks IDs (e.g. MGT004) and garden name fragments to their
 * verified nonprofit websites and volunteer signup pages.
 */
export const KNOWN_GARDENS: Record<string, KnownGardenInfo> = {
  mgt004: {
    volunteerUrl: 'https://albertsgarden.org',
    websiteUrl: 'https://albertsgarden.org',
  },
  albert: {
    volunteerUrl: 'https://albertsgarden.org',
    websiteUrl: 'https://albertsgarden.org',
  },
  mgt001: {
    volunteerUrl: 'https://www.6bcgarden.org/',
    websiteUrl: 'https://www.6bcgarden.org/',
  },
  '6bc': {
    volunteerUrl: 'https://www.6bcgarden.org/',
    websiteUrl: 'https://www.6bcgarden.org/',
  },
  mgt005: {
    volunteerUrl: 'https://www.allpeoplesgarden.org',
    websiteUrl: 'https://www.allpeoplesgarden.org',
  },
  'all people': {
    volunteerUrl: 'https://www.allpeoplesgarden.org',
    websiteUrl: 'https://www.allpeoplesgarden.org',
  },
  'liz christy': {
    volunteerUrl: 'https://www.nycgovparks.org/opportunities/volunteer/group/liz-christy-garden',
    websiteUrl: 'https://www.nycgovparks.org/opportunities/volunteer/group/liz-christy-garden',
  },
  campos: {
    volunteerUrl: 'https://www.camposcommunitygarden.org',
    websiteUrl: 'https://www.camposcommunitygarden.org',
  },
  'la plaza cultural': {
    volunteerUrl: 'https://laplazacultural.com',
    websiteUrl: 'https://laplazacultural.com',
  },
  'el sol brillante': {
    volunteerUrl: 'https://elsolbrillante.org',
    websiteUrl: 'https://elsolbrillante.org',
  },
  '6th & b': {
    volunteerUrl: 'https://www.6bgarden.org/',
    websiteUrl: 'https://www.6bgarden.org/',
  },
  'east new york farms': {
    volunteerUrl: 'https://www.eastnewyorkfarms.org',
    websiteUrl: 'https://www.eastnewyorkfarms.org',
  },
  'harlem grown': {
    volunteerUrl: 'https://harlemgrown.volunteerhub.com/vv2/#_',
    websiteUrl: 'https://www.harlemgrown.org',
  },
  '134th street farm': {
    volunteerUrl: 'https://harlemgrown.volunteerhub.com/vv2/#_',
    websiteUrl: 'https://www.harlemgrown.org',
  },
  '127th street farm': {
    volunteerUrl: 'https://harlemgrown.volunteerhub.com/vv2/#_',
    websiteUrl: 'https://www.harlemgrown.org',
  },
  '131st street farm': {
    volunteerUrl: 'https://harlemgrown.volunteerhub.com/vv2/#_',
    websiteUrl: 'https://www.harlemgrown.org',
  },
};
