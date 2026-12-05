// Preview candidate only; not wired into production.
const roles = new Set(["manager","catalog","translation","news","images","quality_security"]);
export function authorize({header, authenticate, managerOnly = false}) {
  const role = authenticate(header);
  if (!roles.has(role)) return {ok:false,status:401};
  if (managerOnly && role !== "manager") return {ok:false,status:403};
  return {ok:true,role};
}
