import type { JSX } from "preact";
import { ConsentAction } from "../../shared/controls/consent-action";
import { FilePicker, readTextFile } from "../../shared/controls/file-picker";
import { useEffect, useRef, useState } from "preact/hooks";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import type { ExpenseSaveOutcome } from "../../../../applications/session/expense-model";
import { ShowWhen } from "../../shared/ui/show-when";
import { Disclosure } from "../../shared/controls/disclosure";
import { Notice } from "../../shared/controls/notice";
import { saveText } from "../../presentation/save-text";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";
import { ToolRow } from "../../shared/controls/rows/tool-row";
import { StatusTag } from "../../shared/controls/status-tag";

/** The backup of the work expenses, as a row of Your data. It stays mounted while closed: it holds a chosen file and the lock. */
export function ExpenseDataTools(props: {
  readonly days: number;
  readonly commands: number;
  readonly conflicts: number;
  readonly initialized: boolean;
  readonly ready: boolean;
  readonly connected: boolean;
  readonly message?: string;
  readonly pending: boolean;
  readonly onExport: () => string;
  readonly onPreview: (
    text: string,
  ) => { readonly days: number; readonly commands: number; readonly conflicts: number } | null;
  readonly onRestore: (text: string) => Promise<ExpenseSaveOutcome>;
  readonly onCheck: () => Promise<ExpenseSaveOutcome>;
  readonly onSync: () => Promise<void>;
  readonly onLock: (locked: boolean) => void;
}): JSX.Element {
  const [preview, setPreview] = useState<{ text: string; days: number; commands: number; conflicts: number } | null>(
    null,
  );
  const { busy, run } = usePendingAction();
  // Which operation runs, or ran last. It only names the work while the screen is busy.
  const [operation, setOperation] = useState<"connect" | "restore" | "check">("connect");
  const [told, setTold] = useState({ message: "", unknown: false });
  const { message } = told;
  /** `unknown` is for the answer to a restore nobody can give yet; any later message is ordinary again. */
  const setMessage = (words: string, unknown = false): void => {
    setTold({ message: words, unknown });
  };
  const [uncertain, setUncertain] = useState(false);
  const mounted = useRef(true);
  const hasHistory = props.initialized && props.commands > 0;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      props.onLock(false);
    };
  }, [props.onLock]);
  function download(): void {
    const url = URL.createObjectURL(new Blob([props.onExport()], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "foliodash-work-expenses.json";
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    setMessage("Expense backup downloaded. It includes the complete saved correction history.");
  }
  async function recover(check = false): Promise<void> {
    if (!check && preview === null) return;
    await run(async () => {
      setOperation(check ? "check" : "restore");
      props.onLock(true);
      try {
        const result = check ? await props.onCheck() : await props.onRestore(preview?.text ?? "");
        if (!mounted.current) return;
        const unknown = isUncertainSave(result);
        setUncertain(unknown);
        if (result.status === "saved") {
          setMessage(check ? saveText.expenseRestore.checked(result) : saveText.expenseRestore.text(result));
          setPreview(null);
        } else setMessage(result.message, unknown);
        props.onLock(unknown);
      } catch {
        if (mounted.current) {
          setUncertain(true);
          setMessage(saveText.expenseRestore.lost, true);
        }
      }
    });
  }
  async function sync(): Promise<void> {
    await run(async () => {
      setOperation("connect");
      props.onLock(true);
      try {
        await props.onSync();
        if (mounted.current)
          setMessage("Google and your expense records are checked. Your chosen backup is still here.");
      } catch (error) {
        if (mounted.current)
          setMessage(
            error instanceof Error
              ? error.message
              : "Google could not be checked. Your backup is still selected; connect and check again.",
          );
      } finally {
        if (mounted.current) props.onLock(uncertain);
      }
    });
  }
  async function chooseBackup(file: File): Promise<void> {
    setPreview(null);
    const read = await readTextFile(file, 2_000_000);
    if (!read.ok) {
      setMessage(
        read.problem === "too-large"
          ? "Choose an expense backup smaller than 2 MB."
          : "The backup could not be read. Nothing was changed.",
      );
      return;
    }
    const text = read.content;
    const checked = props.onPreview(text);
    if (checked === null) {
      setMessage("This backup failed its format, history or checksum checks. Nothing was changed.");
      return;
    }
    setPreview({ text, ...checked });
    setMessage("Backup checked. Review what it holds before you restore it.");
  }
  return (
    <ToolRow
      class="account-expenses"
      name="Work expenses backup"
      description="Download a copy, or restore one"
      status={(props.conflicts > 0 || props.pending || uncertain) && <StatusTag tone="review">To do</StatusTag>}
    >
      <p>Your work expenses are a separate checked record in the same Google Sheet, with a backup of their own.</p>
      <dl class="facts stacked">
        <div>
          <dt>Recorded days</dt>
          <dd>{props.days}</dd>
        </div>
        <div>
          <dt>Saved entries and corrections</dt>
          <dd>{props.commands}</dd>
        </div>
        <div>
          <dt>Conflicting days to review</dt>
          <dd>{props.conflicts}</dd>
        </div>
      </dl>
      <p class="hint">
        The JSON backup contains private amounts and every saved correction. It can restore expense history into an
        empty expense store; it does not replace or merge an existing history.
      </p>
      <ShowWhen value={!props.ready}>
        <Notice
          tone="warning"
          action={
            <Button
              disabled={busy}
              onClick={() => {
                void sync();
              }}
            >
              {props.connected ? "Check expense records" : "Connect and check expense records"}
            </Button>
          }
        >
          <p>
            {props.message ||
              (props.connected
                ? "Check your expense records against Google before restoring. Your selected backup stays here."
                : "Connect to Google and check your expense records before restoring. Your selected backup stays here.")}
          </p>
        </Notice>
      </ShowWhen>
      <Button disabled={props.commands === 0 || busy} onClick={download}>
        Download expense backup
      </Button>
      <Disclosure summary="Restore an expense backup">
        <p>
          Choose a FolioDash expense backup to check it first. Selecting a file does not write to Google. Restore
          requires your confirmation and preserves portfolio data.
        </p>
        <FilePicker
          label="Expense backup (JSON)"
          kind="json"
          disabled={busy || uncertain || props.pending}
          onChoose={([file]) => void chooseBackup(file)}
        />
        <ShowWhen value={preview}>
          {(preview) => (
            <Notice
              tone="result"
              role="static"
              action={
                !hasHistory && (
                  <ConsentAction
                    subject={preview.text}
                    look="plain"
                    level="primary"
                    label="Restore expense history"
                    question="Restore this history into your empty expense record?"
                    confirmLabel="Yes, restore it"
                    keepLabel="Not now"
                    busyLabel="Restoring…"
                    disabled={busy || uncertain}
                    blocked={!props.ready || props.pending}
                    onConfirm={() => recover()}
                  >
                    {props.ready
                      ? "Your portfolio is not changed."
                      : "Your portfolio is not changed. You can restore once your expense records are checked."}
                  </ConsentAction>
                )
              }
            >
              <p>
                {preview.days} recorded days, {preview.commands} saved entries and corrections, {preview.conflicts}{" "}
                conflicting days requiring review.
              </p>
              {hasHistory && (
                <p>
                  Your expense store already contains saved history. Restore will refuse to overwrite it. Existing
                  entries can be corrected in Expenses.
                </p>
              )}
              {(props.pending || uncertain) && <p class="notice-next">{saveText.expenseRestore.doNotRepeat}</p>}
            </Notice>
          )}
        </ShowWhen>
        <ShowWhen value={uncertain || props.pending}>
          <Button disabled={busy} onClick={() => void recover(true)}>
            Check original recovery or save
          </Button>
        </ShowWhen>
      </Disclosure>
      <LiveStatus as="div">
        <ShowWhen value={busy}>
          <p>
            {operation === "connect"
              ? "Connecting to Google and checking your expense records…"
              : operation === "check"
                ? "Checking the original operation…"
                : "Restoring your expense records and checking the result…"}
          </p>
        </ShowWhen>
        <ShowWhen value={!busy && message !== ""}>
          <Notice tone={told.unknown ? "unknown" : "info"} role="static">
            <p>{message}</p>
          </Notice>
        </ShowWhen>
      </LiveStatus>
    </ToolRow>
  );
}
