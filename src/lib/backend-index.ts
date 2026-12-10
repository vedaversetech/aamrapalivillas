import { DATA_MODE } from "./config";
import type { Backend } from "./backend";

let backendPromise: Promise<Backend> | null = null;

export function getBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise =
      DATA_MODE === "mysql"
        ? import("./backend-mysql").then((m) => m.mysqlBackend)
        : DATA_MODE === "firebase"
          ? import("./backend-firebase").then((m) => m.firebaseBackend)
          : import("./backend-demo").then((m) => m.demoBackend);
  }
  return backendPromise;
}

export function isMysqlMode() {
  return DATA_MODE === "mysql";
}
