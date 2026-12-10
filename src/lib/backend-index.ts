import { DEMO_MODE } from "./config";
import type { Backend } from "./backend";

let backendPromise: Promise<Backend> | null = null;

export function getBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = DEMO_MODE
      ? import("./backend-demo").then((m) => m.demoBackend)
      : import("./backend-firebase").then((m) => m.firebaseBackend);
  }
  return backendPromise;
}
