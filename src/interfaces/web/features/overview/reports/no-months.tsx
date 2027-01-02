import type { JSX } from "preact";
import { ButtonLink } from "../../../shared/controls/actions/button-link";
import { Card } from "../../../shared/controls/cards/card";
import { Icon } from "../../../shared/ui/icons";

/** What Reports says before the first statement: there is no month to report on yet. */
export function NoMonths(): JSX.Element {
  return (
    <Card class="empty-portfolio">
      <p>No statements have been imported yet.</p>
      <ButtonLink level="primary" href="#import">
        Add your first statement <Icon name="chevron" size={16} />
      </ButtonLink>
    </Card>
  );
}
