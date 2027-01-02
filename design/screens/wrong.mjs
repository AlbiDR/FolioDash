// The boards, one page each. Every board has a phone and a desktop frame made from the same states.
import { pageOf } from "./wrong-kit.mjs";
import { stepBoard } from "./step.mjs";
import { statementSave, longSaves, otherSaves } from "./wrong-saves.mjs";
import { errors, confirms } from "./wrong-problems.mjs";
import { empty } from "./wrong-empty.mjs";
import { signIn, header, hidden } from "./wrong-connect.mjs";
import { priceOffer } from "./states/price-offer-states.mjs";
import { portfolioStates } from "./states/portfolio-states.mjs";
import { fundStates } from "./states/fund-states.mjs";
import { readingStates, hiddenStates } from "./states/chart-states.mjs";
import { dayEntry, corrections, summaries } from "./states/expense-states.mjs";
import { cashQuestions } from "./states/cash-questions.mjs";
import { yourData } from "./states/your-data-states.mjs";
import { historyFile } from "./states/history-states.mjs";
import * as headerStates from "./states/header-states.mjs";
import * as checkpointStates from "./states/checkpoint-states.mjs";
import * as reportStates from "./states/report-states.mjs";
import * as activityStates from "./states/activity-states.mjs";

const page = (name, rows) => pageOf(name, rows, rows);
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
  page("Day entry", dayEntry),
  page("Day corrections", corrections),
  page("Expense summaries", summaries),
  page("Cash questions", cashQuestions),
  stepBoard,
  page("Reading a chart", readingStates),
  page("Portfolio states", [...portfolioStates, ...priceOffer]),
  page("Fund states", fundStates),
  page("Hidden amounts on charts", hiddenStates),
  page("Your data states", yourData),
  page("History file states", historyFile),
  pageOf("Status in the header", headerStates.phone, headerStates.desktop),
  pageOf("Checkpoint states", checkpointStates.phone, checkpointStates.desktop),
  pageOf("Report states", reportStates.phone, reportStates.desktop),
  pageOf("Activity states", activityStates.phone, activityStates.desktop),
];
