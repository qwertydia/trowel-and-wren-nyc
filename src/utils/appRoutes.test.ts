/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { parseAppRoute, buildAppRouteUrl } from './appRoutes.ts';

test('parseAppRoute handles default, page, and sub-tab deep links', () => {
  const root = parseAppRoute('');
  assert.strictEqual(root.activeTab, 'cards');
  assert.strictEqual(root.allEventsView, 'calendar');
  assert.strictEqual(root.hasExplicitRoute, false);

  const orgs = parseAppRoute('?page=resources&tab=organizations');
  assert.strictEqual(orgs.activeTab, 'resources');
  assert.strictEqual(orgs.resourceTab, 'organizations');
  assert.strictEqual(orgs.hasExplicitRoute, true);

  const orgsAlias = parseAppRoute('?tab=other-organizations');
  assert.strictEqual(orgsAlias.activeTab, 'resources');
  assert.strictEqual(orgsAlias.resourceTab, 'organizations');
  assert.strictEqual(orgsAlias.hasExplicitRoute, true);

  const feeds = parseAppRoute('?page=resources&tab=feeds');
  assert.strictEqual(feeds.activeTab, 'resources');
  assert.strictEqual(feeds.resourceTab, 'feeds');

  const grid = parseAppRoute('?page=by-date&tab=grid');
  assert.strictEqual(grid.activeTab, 'cards');
  assert.strictEqual(grid.allEventsView, 'grid');

  const weekendList = parseAppRoute('?page=weekend&tab=list');
  assert.strictEqual(weekendList.activeTab, 'schedule');
  assert.strictEqual(weekendList.weekendSubTab, 'list');

  const mapPage = parseAppRoute('?page=map');
  assert.strictEqual(mapPage.activeTab, 'map');

  const sourcesPage = parseAppRoute('?page=sources');
  assert.strictEqual(sourcesPage.activeTab, 'sources');
});

test('buildAppRouteUrl generates clean URLs and preserves event query param', () => {
  const base = 'https://trowelandwren.nyc/?event=nycparks-123#';

  assert.strictEqual(
    buildAppRouteUrl(base, {
      activeTab: 'cards',
      allEventsView: 'calendar',
      weekendSubTab: 'map',
      resourceTab: 'portals',
    }),
    'https://trowelandwren.nyc/?event=nycparks-123'
  );

  assert.strictEqual(
    buildAppRouteUrl(base, {
      activeTab: 'resources',
      allEventsView: 'calendar',
      weekendSubTab: 'map',
      resourceTab: 'organizations',
    }),
    'https://trowelandwren.nyc/?event=nycparks-123&page=resources&tab=organizations'
  );

  assert.strictEqual(
    buildAppRouteUrl(base, {
      activeTab: 'schedule',
      allEventsView: 'calendar',
      weekendSubTab: 'list',
      resourceTab: 'portals',
    }),
    'https://trowelandwren.nyc/?event=nycparks-123&page=weekend&tab=list'
  );
});
