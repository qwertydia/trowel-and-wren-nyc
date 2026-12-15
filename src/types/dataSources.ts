export type DataSourceType = 'live_api';

export type DataSourceStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface DataSourceMetadata {
  id: string; // e.g. 'greenthumb-opendata', 'nycparks-opendata', 'nycparks-permits-opendata'
  name: string;
  shortName: string;
  publisher: string;
  agency: string;
  portalUrl: string; // dataset landing page on data.cityofnewyork.us or official org site
  endpointUrl?: string; // SODA JSON API URL
  datasetId?: string; // 4x4 ID e.g. 'p78i-pat6', 'w3wp-dpdi', 'tvpp-9vvx'
  type: DataSourceType;
  format: string; // e.g. 'SODA 2.0 REST API (JSON)', 'Client LocalStorage'
  sourceLastUpdated: string | null; // From server header Last-Modified or metadata
  lastPulledAt: string | null; // Date and time when this app last pulled data from this source
  recordCount: number;
  status: DataSourceStatus;
  statusMessage?: string;
  updateFrequency: string; // e.g. "Updated Daily", "Weekly", "User Driven"
  description: string;
  fieldsUsed: string[];
}

export interface DynamicPullOptions {
  batchSize?: number;
  offset?: number;
  borough?: string;
}
