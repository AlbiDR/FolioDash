import type { ComponentChildren } from "preact";
import type {
  ConnectOutcome,
  RestoreOutcome,
  SessionState,
  TidyOutcome,
  VerifyOutcome,
} from "../../../../applications/session/session-model";
import type { FolderOutcome } from "../../../../applications/session/session-model";
import type { Message } from "./connect-text";
import type { RemoteSave } from "../../../../applications/import/import-model";

export interface AccountActions {
  connect(): Promise<ConnectOutcome>;
  refresh(): Promise<ConnectOutcome>;
  /** Renews Google access with the remembered account, or lets the person choose another. */
  reconnect(options?: { readonly differentAccount?: boolean }): Promise<ConnectOutcome>;
  restore(): Promise<RestoreOutcome>;
  verify(): Promise<VerifyOutcome>;
  tidy(): Promise<TidyOutcome>;
  /** Looks, with access it already has, whether the sheet is in the FolioDash folder. */
  checkFolder(): Promise<void>;
  /** Moves the sheet into the folder the person chose, when several were found. */
  placeInFolder(chosen: string): Promise<FolderOutcome>;
  forget(): void;
  /** Remembers a client ID on this device. Returns false if it is not shaped like one. */
  setClientId(text: string): boolean;
}

export interface AccountViewProps {
  readonly state: SessionState;
  readonly now: number;
  readonly clientConfigured: boolean;
  /** On the made-up account of demo mode, whose sheet and folder have no address to open. */
  readonly demo?: boolean;
  readonly actions: AccountActions;
  readonly expenseCommands?: number;
  readonly expenseDays?: number;
  /** The rows of other features in the list of what can be done here, and the build this page runs. The app passes them. */
  readonly expenses?: ComponentChildren;
  readonly demoMode?: ComponentChildren;
  readonly build?: ComponentChildren;
  /** How many checkpoints this device holds (the connected workbook and any preserved copies). */
  readonly checkpointCount?: number;
  readonly revisionSave?: RemoteSave;
  /** What came of the last action on the connection, and the way to say it, kept by whoever can outlive this view. */
  readonly answer?: readonly [message: Message | null, say: (message: Message | null) => void];
}
