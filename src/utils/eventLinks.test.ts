/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import type { NatureEvent } from '../types/natureEvents.ts';
import {
  resolveEventDetailsLink,
  resolveEventDataSourceLink,
  buildEventShareUrl,
  parseSharedEventId,
  buildUrlWithoutSharedEvent,
  resolveSharedEvent,
} from './eventLinks.ts';

function makeEvent(overrides: Partial<NatureEvent> = {}): NatureEvent {
  return {
    id: 'test-1',
    title: 'Sample Nature Event',
    orgName: 'NYC Parks & Recreation',
    orgWebsite: 'https://www.nycgovparks.org',
    isNonprofit: false,
    borough: 'Manhattan',
    neighborhood: 'Harlem',
    venueName: 'Marcus Garvey Park',
    address: '18 Mt Morris Park W, New York, NY',
    coordinates: { lat: 40.804, lng: -73.943 },
    locationType: 'Public Park',
    activityType: 'Park Care & Cleanups',
    recurrence: 'One-time',
    scheduleDetails: '2026-12-19, 10:00 AM – 12:00 PM',
    nextDate: '2026-12-19',
    timeString: '10:00 AM – 12:00 PM',
    registrationType: 'Drop-in (No RSVP)',
    signUpUrl: 'https://www.nycgovparks.org/events/2026/12/19',
    parkUrl: 'https://www.nycgovparks.org/events/guid/abc-123',
    description: 'Sample event description.',
    shortSummary: 'Sample summary.',
    nearestSubway: '125th St',
    transitEstimates: {},
    dataSourceId: 'nycparks-opendata',
    ...overrides,
  };
}

test('resolveEventDetailsLink handles NYC Parks direct event pages and date fallbacks', () => {
  const direct = resolveEventDetailsLink(makeEvent());
  assert.strictEqual(direct.url, 'https://www.nycgovparks.org/events/guid/abc-123');
  assert.strictEqual(direct.modalLabel, 'View Event Details on NYC Parks');
  assert.strictEqual(direct.cardLabel, 'NYC Parks Page');

  const dateCalendar = resolveEventDetailsLink(
    makeEvent({
      dataSourceId: 'nycparks-permits-opendata',
      parkUrl: 'https://www.nycgovparks.org/events/2026/12/19',
    })
  );
  assert.strictEqual(dateCalendar.modalLabel, 'View NYC Parks Calendar for Date');
  assert.strictEqual(dateCalendar.cardLabel, 'NYC Parks Calendar');
});

test('resolveEventDetailsLink handles GreenThumb gardens', () => {
  const garden = resolveEventDetailsLink(
    makeEvent({
      dataSourceId: 'greenthumb-opendata',
      orgName: "Albert's Garden",
      locationType: 'Community Garden',
      parkUrl: 'https://albertsgarden.org',
      signUpUrl: 'https://albertsgarden.org',
    })
  );
  assert.strictEqual(garden.url, 'https://albertsgarden.org');
  assert.strictEqual(garden.modalLabel, 'View Official Garden Page');
  assert.strictEqual(garden.cardLabel, 'Garden Page');
});

test('resolveEventDetailsLink generically formats nonprofit links like Harlem Grown and future orgs', () => {
  const harlemGrown = resolveEventDetailsLink(
    makeEvent({
      dataSourceId: 'harlem-grown',
      orgName: 'Harlem Grown',
      isNonprofit: true,
      locationType: 'Urban Farm',
      registrationType: 'Free RSVP Required',
      parkUrl: 'https://harlemgrown.volunteerhub.com/vv2/#_',
      signUpUrl: 'https://harlemgrown.volunteerhub.com/vv2/event/3a64c910-2495-45b1-b257-6ab01d61870d',
    })
  );
  assert.strictEqual(
    harlemGrown.url,
    'https://harlemgrown.volunteerhub.com/vv2/event/3a64c910-2495-45b1-b257-6ab01d61870d'
  );
  assert.strictEqual(harlemGrown.modalLabel, 'View & Sign Up on Harlem Grown');
  assert.strictEqual(harlemGrown.cardLabel, 'Event Page');

  const futureNonprofit = resolveEventDetailsLink(
    makeEvent({
      dataSourceId: 'grownyc-markets',
      orgName: 'GrowNYC',
      isNonprofit: true,
      locationType: 'Urban Farm',
      registrationType: 'Drop-in (No RSVP)',
      parkUrl: 'https://www.grownyc.org/compost',
      signUpUrl: 'https://www.grownyc.org/compost/schedule',
    })
  );
  assert.strictEqual(futureNonprofit.url, 'https://www.grownyc.org/compost/schedule');
  assert.strictEqual(futureNonprofit.modalLabel, 'View Event Details on GrowNYC');

  const lesEvent = resolveEventDetailsLink(
    makeEvent({
      dataSourceId: 'les-ecology-center',
      orgName: 'Lower East Side Ecology Center',
      isNonprofit: true,
      locationType: 'Urban Farm',
      registrationType: 'Free RSVP Required',
      parkUrl: 'https://www.lesecologycenter.org/calendar/systems-tools-and-scales/',
      signUpUrl: 'https://nyccommunitycompostnetwork.org/mc-registration',
    })
  );
  assert.strictEqual(
    lesEvent.url,
    'https://www.lesecologycenter.org/calendar/systems-tools-and-scales/'
  );
  assert.strictEqual(
    lesEvent.modalLabel,
    'View Event Details on Lower East Side Ecology Center'
  );
});

test('resolveEventDataSourceLink uses INITIAL_DATA_SOURCES and falls back cleanly for new sources', () => {
  const hgSource = resolveEventDataSourceLink(
    makeEvent({
      dataSourceId: 'harlem-grown',
      orgName: 'Harlem Grown',
      dataSourceUrl: undefined,
      dataSourceName: undefined,
    })
  );
  assert.strictEqual(hgSource.url, 'https://harlemgrown.volunteerhub.com/vv2/#_');
  assert.strictEqual(hgSource.linkText, 'Harlem Grown');

  const customSource = resolveEventDataSourceLink(
    makeEvent({
      dataSourceId: 'brooklyn-grange',
      orgName: 'Brooklyn Grange',
      dataSourceUrl: 'https://www.brooklyngrangefarm.com/events',
      dataSourceName: 'Brooklyn Grange Events',
    })
  );
  assert.strictEqual(customSource.url, 'https://www.brooklyngrangefarm.com/events');
  assert.strictEqual(customSource.label, 'Brooklyn Grange Events');
  assert.strictEqual(customSource.linkText, 'Brooklyn Grange');
});

test('event share URL helpers build, parse, and remove the event query parameter cleanly', () => {
  const shareUrl = buildEventShareUrl(
    'nycparks-2312886',
    'https://trowelandwren.nyc/?foo=bar#'
  );
  assert.strictEqual(shareUrl, 'https://trowelandwren.nyc/?foo=bar&event=nycparks-2312886');
  assert.strictEqual(parseSharedEventId('?foo=bar&event=nycparks-2312886'), 'nycparks-2312886');
  assert.strictEqual(parseSharedEventId('?event=%20%20'), null);
  assert.strictEqual(parseSharedEventId(''), null);

  const cleanedUrl = buildUrlWithoutSharedEvent(shareUrl);
  assert.strictEqual(cleanedUrl, 'https://trowelandwren.nyc/?foo=bar');
});

test('resolveSharedEvent prefers active resolved events and falls back to all cached events', () => {
  const active = makeEvent({ id: 'shared-1', nextDate: '2026-12-20' });
  const rawActiveDuplicate = makeEvent({ id: 'shared-1', nextDate: '2026-12-10' });
  const seasonalOnly = makeEvent({ id: 'gt-10', dataSourceId: 'greenthumb-opendata' });

  assert.strictEqual(
    resolveSharedEvent([active], [rawActiveDuplicate, seasonalOnly], 'shared-1'),
    active
  );
  assert.strictEqual(
    resolveSharedEvent([active], [rawActiveDuplicate, seasonalOnly], 'gt-10'),
    seasonalOnly
  );
  assert.strictEqual(
    resolveSharedEvent([active], [rawActiveDuplicate, seasonalOnly], 'missing-id'),
    null
  );
});

