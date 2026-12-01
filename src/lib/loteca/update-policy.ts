export const LIVE_POLL_MS = 10_000;
export const LIVE_SOURCE_SECONDS = 10;

/** Only an official, complete schedule may advance the contest. */
export function nextContestNumber(lastNumber: number, announcedNext: number, scheduleNumber: number | undefined, games: number): number {
  return scheduleNumber != null && scheduleNumber > lastNumber && games === 14 ? scheduleNumber : announcedNext;
}

export function caixaCheckSeconds(roundEnded: boolean): number {
  return roundEnded ? 60 : 1800;
}