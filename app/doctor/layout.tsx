import { RoleGate } from "@/components/auth/RoleGate";

export default function Layout({ children }: LayoutProps<"/doctor">) {
  return <RoleGate segment="doctor">{children}</RoleGate>;
}
