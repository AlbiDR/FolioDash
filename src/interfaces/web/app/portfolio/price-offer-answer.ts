import type { DeviceStorage } from "../../shared/ui/storage/device-storage";

const KEY = "foliodash.price-offer.v1";

/**
 * Whether the person said no to market prices. A no is final: the offer does not come back. `about` is the account it was
 * said in, so a no in demo mode is not a no for the person's own data.
 */
export function offerDeclined(open: () => DeviceStorage, about: string): boolean {
  try {
    return open().getItem(KEY) === about;
  } catch {
    return false;
  }
}

export function declineOffer(open: () => DeviceStorage, about: string): void {
  try {
    open().setItem(KEY, about);
  } catch {
    // Not remembered; the offer still leaves now.
  }
}
