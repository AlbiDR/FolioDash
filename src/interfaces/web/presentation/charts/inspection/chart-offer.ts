import { type ComponentChildren, createContext } from "preact";

/**
 * What a chart may offer about its own days, between the plot and its details. It is handed over the chart, not through
 * it, so an offer that comes, changes or goes never draws the chart again.
 */
export const ChartOffer = createContext<ComponentChildren>(null);
