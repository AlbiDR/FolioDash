/** What a checkpoint save, a withdrawal or a check came to. Only `saved` and `no-change` leave nothing to explain. */
export type CheckpointSaveOutcome =
  | { readonly status: "saved" | "no-change" | "refused" | "not-saved"; readonly message: string }
  /** The save may or may not have happened. Check before trying again. */
  | { readonly status: "unknown"; readonly message: string };
