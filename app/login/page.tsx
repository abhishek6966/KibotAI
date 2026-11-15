import { AuthForm } from "@/components/auth/auth-form";

export default function LoginPage() {
  return <AuthForm mode="login" demoEmail={process.env.DEMO_EMAIL} demoPassword={process.env.DEMO_PASSWORD} />;
}
