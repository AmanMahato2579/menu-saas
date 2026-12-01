import { requireSuperAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { FEATURE_CATALOG, FEATURE_GROUPS, LIMIT_CATALOG } from "@/lib/plan-catalog";
import PlanEditorClient from "./PlanEditorClient";

export const metadata = { title: "Plans – Super Admin" };
export const dynamic = "force-dynamic";

export default async function PlansPage() {
  await requireSuperAdmin();
  const plans = await prisma.plan.findMany({ orderBy: { sortOrder: "asc" } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Plans &amp; Pricing</h1>
        <p className="text-gray-400 text-sm mt-1">
          Create your own plans and name them however you like. There are no fixed plans —
          tick only the features you need, and change them any time.
        </p>
      </div>
      <PlanEditorClient
        plans={JSON.parse(JSON.stringify(plans))}
        features={FEATURE_CATALOG}
        groups={FEATURE_GROUPS}
        limits={LIMIT_CATALOG}
      />
    </div>
  );
}