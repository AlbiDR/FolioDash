/**
 * Imported by a test that reads the lines, dots or bars of the page while they move: here the page draws them itself.
 * In Safari on a Mac a worker draws a moving chart on a canvas over it (worker/hand-over.ts) and the page's own drawing
 * waits unseen, so such a test read a line that stood still. WebKit on Linux, as on GitHub, has no such worker, and the
 * tests passed there and failed on a Mac. The worker's own way is tested in worker-draws.test.tsx.
 */
Reflect.deleteProperty(HTMLCanvasElement.prototype, "transferControlToOffscreen");
