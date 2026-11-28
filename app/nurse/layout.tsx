import { RoleGate } from "@/components/auth/RoleGate";

export default function Layout({ children }: LayoutProps<"/nurse">) {
  return <RoleGate segment="nurse">{children}</RoleGate>;
}
