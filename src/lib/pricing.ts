/**
 * Single source of truth for the lowest client-facing entry price.
 *
 * Shared by the Services pricing UI and the Contact budget helper so the two
 * can never advertise different "starting at" numbers.
 */
export const LAUNCH_LITE_PRICE = 149;

/** Formatted for display, e.g. "$149". */
export const formatLaunchLitePrice = (): string => `$${LAUNCH_LITE_PRICE.toLocaleString()}`;
