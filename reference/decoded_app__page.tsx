import { readState } from "@/lib/db";
import HousekeepingApp from "./HousekeepingApp";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const state = readState();
  return <HousekeepingApp initialChecks={state.checks} />;
}
