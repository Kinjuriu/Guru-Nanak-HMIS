import { RoleGate } from "@/components/auth/RoleGate";

export default function Layout({ children }: LayoutProps<"/admin">) {
  return <RoleGate segment="admin">{children}</RoleGate>;
}
