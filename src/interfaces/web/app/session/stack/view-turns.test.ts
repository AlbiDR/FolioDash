import { expect, it } from "vitest";
import { ViewTurns } from "./view-turns";

it("runs one turn at a time in the order they were asked for, and goes on after one that fails", async () => {
  const turns = new ViewTurns();
  const log: string[] = [];
  const turn = (name: string, fails = false) =>
    turns.run(async () => {
      log.push(`${name} starts`);
      await Promise.resolve();
      log.push(`${name} ends`);
      if (fails) throw new Error(`Synthetic failure of ${name}`);
      return name;
    });
  const results = await Promise.allSettled([turn("first"), turn("second", true), turn("third")]);
  expect(log).toEqual(["first starts", "first ends", "second starts", "second ends", "third starts", "third ends"]);
  expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
});
