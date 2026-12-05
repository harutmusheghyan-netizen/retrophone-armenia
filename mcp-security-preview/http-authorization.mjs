import {authorize} from "./authorization.mjs";
// Integration candidate: all callers must supply the actual authenticator.
export function authorizeRequest(req, authenticate, {managerOnly = false} = {}) {
  const decision = authorize({header:req.headers?.authorization, authenticate, managerOnly});
  if (!decision.ok) {
    return {status:decision.status, body:{error:decision.status===401?"Unauthorized":"Forbidden"}};
  }
  return {status:200, role:decision.role};
}
