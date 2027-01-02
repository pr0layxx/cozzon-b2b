import path from "node:path";
import { env } from "../core/config.js";
import { invariant } from "../core/http.js";

export function safePath(relative:string){
 const root=path.resolve(env.STORAGE_PATH),full=path.resolve(root,relative);
 invariant(full.startsWith(root+path.sep),"INVALID_PATH","File unavailable",404);return full;
}
export const storedFileMode=env.NGINX_ACCEL?0o640:0o600;
