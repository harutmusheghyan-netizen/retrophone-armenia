// Preview candidate only; not wired into production.
export function authorize({header, authenticate, managerOnly = false}) {
  const role = authenticate(header);
  if (!role) return {ok:false,status:401};
  if (managerOnly && role !== "manager") return {ok:false,status:403};
  return {ok:true,role};
}
