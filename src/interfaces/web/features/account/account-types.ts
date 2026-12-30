import type { ComponentChildren } from "preact";
import type {
  BackupOutcome,
  BackupSettings,
  RestoreBackupOutcome,
} from "../../../../applications/session/backup-model";
import type { FundColor } from "../../presentation/fund-color";
import type {
  AddKeyOutcome,
  ConnectOutcome,
  RestoreOutcome,
  SessionState,
  TidyOutcome,
  UseSheetOutcome,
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
  /** Puts the folder, the sheet, the archive and the backups in order. The old bank tabs go only when the person ticked it. */
  tidy(options?: { readonly removeBankTabs?: boolean }): Promise<TidyOutcome>;
  /** Looks, with access it already has, whether the sheet is in the FolioDash folder. */
  checkFolder(): Promise<void>;
  /** Moves the sheet into the folder the person chose, when several were found. */
  placeInFolder(chosen: string): Promise<FolderOutcome>;
  /** Looks, with access it already has, what backups there are. */
  checkBackups(): Promise<void>;
  /** Keeps how often a backup is made and how many stay. Says whether that was saved. */
  chooseBackups(settings: BackupSettings): Promise<boolean>;
  backUp(): Promise<BackupOutcome>;
  /** Puts a backup in the place of the sheet. Only after the person agreed. */
  restoreBackup(id: string): Promise<RestoreBackupOutcome>;
  /** Uses another portfolio sheet of this account on this device. Only after the person agreed. */
  useSheet(id: string): Promise<UseSheetOutcome>;
  /** Collects the published prices that are missing, with access it already has. */
  checkPrices(): Promise<void>;
  /** Keeps the person's key for the price service and tries it at once. */
  addPriceKey(key: string): Promise<AddKeyOutcome>;
  /** Takes the key away and keeps the prices. Says whether Google took it. */
  removePriceKey(): Promise<boolean>;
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
  /** A link led to Market prices: its row is open and the page goes to it. */
  readonly openPrices?: boolean;
  readonly actions: AccountActions;
  readonly expenseCommands?: number;
  readonly expenseDays?: number;
  /** The rows of other features in the list of what can be done here, and the build this page runs. The app passes them. */
  readonly expenses?: ComponentChildren;
  readonly demoMode?: ComponentChildren;
  readonly build?: ComponentChildren;
  /** Each fund's color, by the fund's own id, as every other screen shows it. */
  readonly fundColors?: ReadonlyMap<string, FundColor>;
  /** How many checkpoints this device holds (the connected workbook and any preserved copies). */
  readonly checkpointCount?: number;
  readonly revisionSave?: RemoteSave;
  /** What came of the last action on the connection, and the way to say it, kept by whoever can outlive this view. */
  readonly answer?: readonly [message: Message | null, say: (message: Message | null) => void];
}
