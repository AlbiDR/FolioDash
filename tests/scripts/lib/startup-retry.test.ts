import { describe, expect, it } from "vitest";
import { PermanentStartupError, startWithRetries } from "../../../scripts/lib/startup-retry.ts";

describe("browser start-up retries", () => {
  it("returns the first attempt that succeeds and retries nothing else", async () => {
    const attempts: number[] = [];
    const retried: number[] = [];
    const value = await startWithRetries(
      "Chrome",
      (attempt) => {
        attempts.push(attempt);
        return attempt < 2 ? Promise.reject(new Error("no DevTools port")) : Promise.resolve("connected");
      },
      {
        attempts: 3,
        onRetry: (_error, next) => {
          retried.push(next);
        },
      },
    );
    expect(value).toBe("connected");
    expect(attempts).toStrictEqual([1, 2]);
    expect(retried).toStrictEqual([2]);
  });

  it("gives up after the configured attempts and keeps the last failure", async () => {
    const cause = new Error("Chrome exited during startup (1).");
    let calls = 0;
    const failure = await startWithRetries(
      "Connecting to Chrome",
      () => {
        calls += 1;
        return Promise.reject(cause);
      },
      { attempts: 3 },
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).toMatchObject({
      message: "Connecting to Chrome failed after 3 attempts. Chrome exited during startup (1).",
      cause,
    });
    expect(calls).toBe(3);
  });

  it("does not retry a permanent failure, because a new attempt cannot fix a missing executable", async () => {
    let calls = 0;
    await expect(
      startWithRetries(
        "Connecting to Chrome",
        () => {
          calls += 1;
          return Promise.reject(new PermanentStartupError("Could not start Chrome. Check CHROME_PATH."));
        },
        { attempts: 3 },
      ),
    ).rejects.toMatchObject({ name: "PermanentStartupError", message: "Could not start Chrome. Check CHROME_PATH." });
    expect(calls).toBe(1);
  });

  it("refuses to run with no attempt", async () => {
    await expect(startWithRetries("Chrome", () => Promise.resolve("never"), { attempts: 0 })).rejects.toThrow(
      RangeError,
    );
  });
});
