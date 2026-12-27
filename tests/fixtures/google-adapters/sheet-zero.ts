import type { RestClient } from "../../../src/adapters/google/rest";
import type { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";

type DescribedSheet = {
  properties: Record<string, unknown>;
  developerMetadata?: (Record<string, unknown> & { location: Record<string, unknown> })[];
};

/**
 * Answers workbook descriptions as Google does for sheet zero: a default-valued scalar ID is left out, and a marker's
 * location says only `locationType: "SHEET"`. The chosen tab is treated as sheet zero, whatever its fake ID is.
 */
export function omittingSheetZero(google: FakeGoogle, isSheetZero: (title: unknown) => boolean): RestClient {
  return async (request) => {
    const answer = await google.client(request);
    if (request.method !== "GET" || request.url.includes("/values")) return answer;
    const body = (await answer.json()) as { sheets?: DescribedSheet[] };
    for (const sheet of body.sheets ?? []) {
      if (!isSheetZero(sheet.properties["title"])) continue;
      const id = sheet.properties["sheetId"];
      delete sheet.properties["sheetId"];
      for (const marker of sheet.developerMetadata ?? []) {
        if (marker.location["sheetId"] !== id) continue;
        delete marker.location["sheetId"];
        marker.location["locationType"] = "SHEET";
      }
    }
    return { ...answer, json: () => Promise.resolve(body) };
  };
}
