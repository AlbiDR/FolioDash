// The boards, one page each. Every board has a phone and a desktop frame made from the same states.
import { board } from "./wrong-kit.mjs";
import { stepBoard } from "./step.mjs";
import { statementSave, longSaves, otherSaves } from "./wrong-saves.mjs";
import { errors, confirms } from "./wrong-problems.mjs";
import { empty } from "./wrong-empty.mjs";
import { signIn, header, hidden } from "./wrong-connect.mjs";

const page = (name, rows) => ({ name, draw: () => [board("phone", 0, name, rows), board("desktop", 470, name, rows)] });
export const boards = [
  page("Save outcomes", statementSave),
  page("Longer saves", longSaves),
  page("Other saves", otherSaves),
  page("Errors and unsaved", errors),
  page("Confirmations", confirms),
  page("Empty and loading", empty),
  page("Sign-in and status", signIn),
  page("Header status", header),
  page("Hidden amounts", hidden),
  stepBoard,
];
