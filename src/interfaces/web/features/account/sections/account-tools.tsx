import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Button } from "../../../shared/controls/actions/button";
import { Card } from "../../../shared/controls/cards/card";
import { YesOrNo } from "../../../shared/controls/choices/yes-or-no";
import { Disclosure } from "../../../shared/controls/disclosure";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ToolColumns, ToolLink, ToolRow } from "../../../shared/controls/rows/tool-row";
import { StatusTag } from "../../../shared/controls/status-tag";
import { useHeightGlide } from "../../../shared/motion/height-glide";
import { ChangeCue } from "../../../shared/ui/change-cue";
import { ShowWhen } from "../../../shared/ui/show-when";
import { describeArchivePlan } from "../drive/archive-text";
import { askRemoval, describeOldTabs, describeRemovalAnswer } from "../drive/bank-tabs-text";
import { describeFolderChoice, describeFolderPlan } from "../drive/folder-text";
import type { AccountShared } from "../use-account-controller";
import { Result } from "./account-result";
import { MarketPricesRow } from "../prices/market-prices-row";
import { BackupsRow } from "./backups-row";
import { describeBackupPlan } from "../drive/backup-text";

function CheckHistory(p: { readonly shared: AccountShared }): JSX.Element {
  const { pending, busy, checkMessage, verify } = p.shared.x;
  return (
    <ToolRow class="account-health" name="Check my history" description="Compare it with your bank statements">
      <p>
        Checks your saved records and compares attached bank statements with your figures. Manual entries have no
        statement to compare. Your data stays unchanged.
      </p>
      <PendingButton
        busy={pending === "verify"}
        label="Check my history"
        busyLabel="Checking your history…"
        disabled={busy}
        onClick={() => void verify()}
      />
      <Result message={checkMessage} />
    </ToolRow>
  );
}

function Organize(p: { readonly shared: AccountShared }): JSX.Element {
  const { state, actions, pending, busy, tidyMessage, tidy, placeInFolder } = p.shared.x;
  const healthy = state.sheet === "ok";
  const checked = healthy ? state.syncedAt : null;
  // Looked at when this screen opens and after each check of the sheet, never on another screen.
  useEffect(() => {
    if (checked !== null) void actions.checkFolder();
  }, [checked, state.workbook?.id]);
  const several = healthy && state.folder?.status === "several" ? state.folder.folders : null;
  const plan = healthy
    ? [describeFolderPlan(state.folder), describeArchivePlan(state.archive), describeBackupPlan(state)]
        .filter((sentence) => sentence !== null)
        .join(" ")
    : "";
  const toDo = plan !== "" || several !== null || state.organization?.status === "needs-attention";
  const words = state.organization?.message ?? "";
  const oldTabs = healthy && state.bankTabs !== undefined && state.bankTabs > 0 ? state.bankTabs : null;
  // The answer is for these tabs of this sheet, and for one attempt: another number of them is another question.
  const question = `${state.workbook?.id ?? ""} ${String(oldTabs)}`;
  const [answered, setAnswered] = useState<{ readonly to: string; readonly answer: "yes" | "no" } | null>(null);
  const answer = answered?.to === question ? answered.answer : "";
  const removeBankTabs = oldTabs !== null && answer === "yes";
  const line = useRef<HTMLElement>(null);
  useHeightGlide(line, words, Infinity, ["--time-notice", "--ease-morph"]);
  return (
    <ToolRow
      class="account-maintenance"
      name="Organize your data"
      description="Put your files back in order"
      status={toDo && <StatusTag tone="review">To do</StatusTag>}
    >
      <ShowWhen value={plan}>{(sentence) => <p>{sentence}</p>}</ShowWhen>
      {state.organization !== undefined && (
        <LiveStatus class="hint" elementRef={line}>
          <ChangeCue value={words}>{words}</ChangeCue>
        </LiveStatus>
      )}
      <Disclosure summary="What organizing changes">
        <p class="hint">
          The tabs are put in order: portfolio, work expenses, bank statements if your sheet has them, then your own
          tabs and the hidden records. A tab FolioDash does not know, or that was changed by hand, is left alone. Your
          records and the bank's files are kept. Statements missing from your archive are added to it, and no page of it
          is removed. New statements go to the archive only. Old bank tabs stay in your sheet until you choose to remove
          them.
        </p>
      </Disclosure>
      <ShowWhen value={several}>
        {(folders) => (
          <Notice
            tone="unknown"
            role="status"
            title={`${folders.length === 2 ? "Two" : "Multiple"} FolioDash folders found`}
            action={folders.map((folder) => (
              <Button key={folder.id} disabled={busy} onClick={() => void placeInFolder(folder.id)}>
                {describeFolderChoice(folder.createdTime)}
              </Button>
            ))}
          >
            <p>FolioDash will not guess which one is yours. Choose where your sheet should go.</p>
          </Notice>
        )}
      </ShowWhen>
      <ShowWhen value={oldTabs}>
        {(count) => (
          <div class="account-old-tabs">
            <p>{describeOldTabs(count, state.archive?.status === "ready")}</p>
            <fieldset disabled={busy}>
              <legend>{askRemoval(count)}</legend>
              <YesOrNo
                question={askRemoval(count)}
                value={answer}
                onAnswer={(given) => {
                  setAnswered({ to: question, answer: given });
                }}
              />
              <LiveStatus class="hint" quietAtFirst>
                <ChangeCue value={answer}>{describeRemovalAnswer(answer, count)}</ChangeCue>
              </LiveStatus>
            </fieldset>
          </div>
        )}
      </ShowWhen>
      <PendingButton
        level="primary"
        busy={pending === "tidy"}
        label="Organize your data"
        busyLabel="Organizing your data…"
        disabled={busy}
        onClick={() => {
          void tidy(removeBankTabs).finally(() => {
            setAnswered(null);
          });
        }}
      />
      <Result message={tidyMessage} />
    </ToolRow>
  );
}

function OtherAccount(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  return (
    <ToolRow name="Use a different Google account" description="Switch to another one">
      <p>
        This first removes the saved copy, any unfinished import or typed statement and Google access from this device,
        even if you then close Google's window. Your Google Sheet is not touched. Each account has its own.
      </p>
      <Button
        disabled={x.busy || !props.clientConfigured}
        onClick={() => {
          x.showAnswer();
          void x.run(() => x.actions.reconnect({ differentAccount: true }), "connect");
        }}
      >
        Use a different Google account
      </Button>
    </ToolRow>
  );
}

/** "What can I do here?": every other task, closed until somebody wants it. */
export function AccountTools(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { state, signedOut } = x;
  return (
    <Card as="section" class="account-tools" title="What can I do here?" titleId="account-tools-heading">
      <ToolColumns
        first={
          signedOut ? undefined : (
            <>
              {state.workbook !== null && <CheckHistory shared={p.shared} />}
              {state.workbook !== null && <Organize shared={p.shared} />}
              {state.workbook !== null && <BackupsRow shared={p.shared} />}
              {state.workbook !== null && <MarketPricesRow shared={p.shared} />}
              <ToolLink name="View checkpoints" description="Totals you saved between statements" href="#checkpoints" />
            </>
          )
        }
      >
        {!signedOut && props.expenses}
        {!signedOut && <OtherAccount shared={p.shared} />}
        {props.demoMode}
      </ToolColumns>
    </Card>
  );
}
