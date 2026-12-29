import type { JSX } from "preact";
import { CardDisclosure } from "../../shared/controls/card-disclosure";

/**
 * What a new person needs before adding a statement: the order of the steps, which files are read and what to have at
 * hand when typing. It says what the reader accepts today (docs/architecture/fideuram-xlsx-layout.md) and nothing more.
 */
export function ImportGuide(): JSX.Element {
  return (
    <CardDisclosure class="import-guide" summary="How it works and what you need">
      <dl class="glossary">
        <div>
          <dt>The steps</dt>
          <dd>
            <ol>
              <li>Choose a file or enter the values, and say whether you bought or sold any funds.</li>
              <li>Check the result.</li>
              <li>Connect Google, if you have not yet, and save to your own spreadsheet.</li>
            </ol>
            Nothing is saved before you confirm.
          </dd>
        </div>
        <div>
          <dt>The bank file</dt>
          <dd>
            The holdings file exactly as Fideuram exports it (.xlsx, with a sheet named Il Mio Patrimonio). Do not
            rearrange its columns. You can choose several files at once, or one workbook with a statement on each sheet.
            Files from other banks, .xls, .csv and PDF are not read: enter those values by hand.
          </dd>
        </div>
        <div>
          <dt>By hand</dt>
          <dd>
            First whether you bought or sold any funds, then what each fund is worth. For a new fund add the ISIN, the
            fund's 12-character code on your bank statement, if it has one. A fund without one is recognized by its
            name, so write it the same way each time.
          </dd>
        </div>
      </dl>
    </CardDisclosure>
  );
}
