import { RoleGate } from "@/components/auth/RoleGate";

export default function Layout({ children }: LayoutProps<"/shift-manager">) {
  return <RoleGate segment="shift-manager">{children}</RoleGate>;
}
