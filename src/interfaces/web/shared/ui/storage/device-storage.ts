/**
 * The slice of Web Storage the remembered choices use, so their behaviour can be tested and a blocked store is
 * survivable. localStorage and sessionStorage both satisfy it.
 */
export interface DeviceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
