import { RoleGate } from "@/components/auth/RoleGate";

export default function Layout({ children }: LayoutProps<"/front-desk">) {
  return <RoleGate segment="front-desk">{children}</RoleGate>;
}
