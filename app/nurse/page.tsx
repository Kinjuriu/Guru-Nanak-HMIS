import { RoleHome } from "@/components/roles/RoleHome";

export default function Page() {
  return <RoleHome segment="nurse" screens={["F3", "F4", "F8"]} />;
}
