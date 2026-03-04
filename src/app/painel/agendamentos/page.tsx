import AppointmentsCRM from "@/components/painel/AppointmentsCRM";
import { requireApprovedSession } from "@/lib/auth/session-helpers";

export default async function PainelAgendamentosPage() {
  await requireApprovedSession();
  return <AppointmentsCRM />;
}
