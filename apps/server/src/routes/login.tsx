import { createFileRoute } from "@tanstack/react-router";
import { LoginScreen } from "@/components/auth/login-screen";
import { gatePublicEntry } from "@/components/auth/web-session";

export const Route = createFileRoute("/login")({
  beforeLoad: () => gatePublicEntry(),
  component: LoginRoute,
});

function LoginRoute() {
  const navigate = Route.useNavigate();
  return <LoginScreen onSuccess={() => navigate({ to: "/app" })} />;
}
