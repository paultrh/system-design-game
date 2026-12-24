import { localised } from '../shared/i18n';
import { jobScheduler } from './cases/job-scheduler';
import { leaderboard } from './cases/leaderboard';
import { messageQueue } from './cases/message-queue';
import { metrics } from './cases/metrics';
import { nearbyPlaces } from './cases/nearby-places';
import { adClicks } from './cases/ad-clicks';
import { aiAssistant } from './cases/ai-assistant';
import { autocomplete } from './cases/autocomplete';
import { distributedCache } from './cases/distributed-cache';
import { chat } from './cases/chat';
import { email } from './cases/email';
import { fileSync } from './cases/file-sync';
import { keyValueStore } from './cases/key-value-store';
import { newsFeed } from './cases/news-feed';
import { notifications } from './cases/notifications';
import { payments } from './cases/payments';
import { rateLimiter } from './cases/rate-limiter';
import { rideHailing } from './cases/ride-hailing';
import { sharedDocs } from './cases/shared-docs';
import { ticketBooking } from './cases/ticket-booking';
import { urlShortener } from './cases/url-shortener';
import { videoStreaming } from './cases/video-streaming';
import { webCrawler } from './cases/web-crawler';
import { ACTS } from '../ops/levels';
import type { Interview } from './types';

/** Highest possible score, the same for every case. */
export { MAX_TOTAL } from './scoring';

/** In the order of the campaign: each case needs a little more than the one before. */
export const INTERVIEWS: readonly Interview[] = localised([
  urlShortener,
  rateLimiter,
  notifications,
  leaderboard,
  ticketBooking,
  autocomplete,
  nearbyPlaces,
  newsFeed,
  chat,
  rideHailing,
  distributedCache,
  videoStreaming,
  fileSync,
  email,
  webCrawler,
  jobScheduler,
  aiAssistant,
  payments,
  adClicks,
  metrics,
  messageQueue,
  keyValueStore,
  sharedDocs,
]);

/** The last cases follow the campaign's final level, in an act of their own. */
export const EXPERT_ACT = ACTS.length + 1;

/** Acts are counted from 1. */
export function interviewsOf(act: number): Interview[] {
  return INTERVIEWS.filter((interview) => interview.act === act);
}

export function interviewById(id: string): Interview | undefined {
  return INTERVIEWS.find((interview) => interview.id === id);
}
