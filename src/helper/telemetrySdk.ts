// Loaded with a dynamic import() only after the visitor agreed to monitoring (see telemetry.ts),
// so neither SDK is part of the first page load.
import { openobserveRum, type RumEvent } from '@openobserve/browser-rum';
import { openobserveLogs, type LogsEvent } from '@openobserve/browser-logs';
import { scrubUrl, isSensitiveRoute, type TelemetryConfig, type TelemetryUser } from './telemetry';
import { frontendVersion } from './version';

// Share of sessions that send RUM data, and share of those that are also recorded as a
// replay. Enough to see errors and slow pages; most visits are not recorded at all.
const SESSION_SAMPLE_RATE = 50;
const SESSION_REPLAY_SAMPLE_RATE = 10;

let replayRunning = false;

// The URL-bearing parts of RUM and log events; which of them exist depends on the event type.
interface UrlBearingEvent {
  view?: { url?: string; referrer?: string };
  resource?: { url?: string };
  error?: { resource?: { url?: string } };
  http?: { url?: string };
}

function scrubRumEvent(rumEvent: RumEvent): boolean {
  const event = rumEvent as UrlBearingEvent;
  if (event.view) {
    if (event.view.url) event.view.url = scrubUrl(event.view.url);
    if (event.view.referrer) event.view.referrer = scrubUrl(event.view.referrer);
  }
  if (event.resource?.url) event.resource.url = scrubUrl(event.resource.url);
  if (event.error?.resource?.url) event.error.resource.url = scrubUrl(event.error.resource.url);
  return true;
}

function scrubLogEvent(logEvent: LogsEvent): boolean {
  const log = logEvent as UrlBearingEvent;
  if (log.view?.url) log.view.url = scrubUrl(log.view.url);
  if (log.view?.referrer) log.view.referrer = scrubUrl(log.view.referrer);
  if (log.http?.url) log.http.url = scrubUrl(log.http.url);
  return true;
}

export function start(config: TelemetryConfig): void {
  openobserveRum.init({
    applicationId: config.appId,
    clientToken: config.clientToken ?? '',
    site: config.site,
    organizationIdentifier: config.org,
    service: 'wildrovers-frontend',
    env: import.meta.env.MODE || 'production',
    version: frontendVersion,
    trackResources: true,
    trackLongTasks: true,
    trackUserInteractions: true,
    apiVersion: 'v1',
    insecureHTTP: config.insecure,
    // Replays never contain page text or form input; sensitive views are not recorded at all.
    defaultPrivacyLevel: 'mask',
    startSessionReplayRecordingManually: true,
    beforeSend: scrubRumEvent,
    sessionSampleRate: SESSION_SAMPLE_RATE,
    sessionReplaySampleRate: SESSION_REPLAY_SAMPLE_RATE
  });

  openobserveLogs.init({
    clientToken: config.clientToken ?? '',
    site: config.site,
    organizationIdentifier: config.org,
    service: 'wildrovers-frontend',
    env: import.meta.env.MODE || 'production',
    version: frontendVersion,
    apiVersion: 'v1',
    insecureHTTP: config.insecure,
    forwardErrorsToLogs: true,
    beforeSend: scrubLogEvent
  });
}

/** An error the app caught itself, as a RUM error (with the current view and session). */
export function reportError(error: unknown, context?: object): void {
  openobserveRum.addError(error, context);
}

export function setUser(user: TelemetryUser): void {
  openobserveRum.setUser({ ...user });
}

/** Starts session replay on ordinary pages and stops it on sensitive ones. */
export function syncReplay(pathname: string): void {
  const sensitive = isSensitiveRoute(pathname);
  if (sensitive && replayRunning) {
    openobserveRum.stopSessionReplayRecording();
    replayRunning = false;
  } else if (!sensitive && !replayRunning) {
    openobserveRum.startSessionReplayRecording();
    replayRunning = true;
  }
}

export function stopReplay(): void {
  if (replayRunning) {
    openobserveRum.stopSessionReplayRecording();
    replayRunning = false;
  }
}
