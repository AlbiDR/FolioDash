import { type RestClient, type RestFailure, callRest, wroteNothing } from "../rest";
import { ORGANIZATION_RUN_METADATA_KEY } from "../sheets-layout";
import { SHEETS } from "./sheets-api";
import { asRecord } from "../../../core/values/record";

/** Read-backs of a run marker after a lost answer: wait each delay, then read. */
export interface RunConfirmation {
  readonly delays: readonly number[];
  readonly wait: (milliseconds: number) => Promise<void>;
}

/** Replaces the run marker inside an organization batch, so the batch carries proof of its own application. */
export function runMarkerRequests(runId: string): unknown[] {
  return [
    {
      deleteDeveloperMetadata: {
        dataFilter: {
          developerMetadataLookup: { metadataKey: ORGANIZATION_RUN_METADATA_KEY, locationType: "SPREADSHEET" },
        },
      },
    },
    {
      createDeveloperMetadata: {
        developerMetadata: {
          metadataKey: ORGANIZATION_RUN_METADATA_KEY,
          metadataValue: runId,
          location: { spreadsheet: true },
          visibility: "DOCUMENT",
        },
      },
    },
  ];
}

/**
 * Whether a batch whose answer was lost applied. The batch is atomic, so finding its own run marker proves the
 * whole batch applied. A failure known not to have written, or a marker never found, stays unconfirmed. Never resends.
 */
export async function confirmedRun(
  rest: RestClient,
  token: string,
  workbookId: string,
  runId: string,
  failure: RestFailure,
  confirm: RunConfirmation,
): Promise<boolean> {
  if (wroteNothing(failure)) return false;
  for (const delay of confirm.delays) {
    if (delay > 0) await confirm.wait(delay);
    if (await hasRunMarker(rest, token, workbookId, runId)) return true;
  }
  return false;
}

async function hasRunMarker(rest: RestClient, token: string, workbookId: string, runId: string): Promise<boolean> {
  const answer = await callRest(rest, token, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(workbookId)}?fields=developerMetadata`,
  });
  if (!answer.ok) return false;
  const metadata = asRecord(answer.value)?.["developerMetadata"];
  return (Array.isArray(metadata) ? (metadata as unknown[]) : []).some(
    (item) =>
      asRecord(item)?.["metadataKey"] === ORGANIZATION_RUN_METADATA_KEY &&
      asRecord(item)?.["metadataValue"] === runId &&
      asRecord(asRecord(item)?.["location"])?.["spreadsheet"] === true,
  );
}
