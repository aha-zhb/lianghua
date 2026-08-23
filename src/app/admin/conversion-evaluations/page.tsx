import { ConversionEvaluationCenter } from "@/app/admin/conversion-evaluations/ConversionEvaluationCenter";
import { AdminLoginRequired, AdminShell } from "@/app/admin/AdminShell";
import { CONVERSION_EVAL_TEST_SETS, listConversionEvalRuns } from "@/server/ai/conversion-evaluation";
import { requireLocalConversionEvaluationUser } from "@/server/admin/local-conversion-evaluation-auth";
import { isLocalConversionEvaluationEnabled } from "@/server/env";
import { notFound } from "next/navigation";
import { ApiError } from "@/server/http/api-response";

export const dynamic = "force-dynamic";

export default async function ConversionEvaluationsPage() {
  if (!isLocalConversionEvaluationEnabled()) notFound();
  let context: Awaited<ReturnType<typeof requireLocalConversionEvaluationUser>>;
  try {
    context = await requireLocalConversionEvaluationUser();
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAUTHORIZED") return <AdminLoginRequired />;
    throw error;
  }

  const testSet = CONVERSION_EVAL_TEST_SETS[0];
  const runs = await listConversionEvalRuns(testSet.id);

  return (
    <AdminShell active="conversion-evaluations" adminPhone={context.user.phone}>
      <ConversionEvaluationCenter initialRuns={runs.map(serializeRun)} testSets={CONVERSION_EVAL_TEST_SETS.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        caseCount: item.cases.length,
        cases: item.cases.map((testCase) => ({ name: testCase.name, targetPlatform: testCase.targetPlatform, focus: testCase.focus }))
      }))} />
    </AdminShell>
  );
}

function serializeRun(run: Awaited<ReturnType<typeof listConversionEvalRuns>>[number]) {
  return run;
}
