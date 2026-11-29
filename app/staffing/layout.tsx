import { RoleGate } from "@/components/auth/RoleGate";

export default function Layout({ children }: LayoutProps<"/staffing">) {
  return <RoleGate segment="shift-manager">{children}</RoleGate>;
}
