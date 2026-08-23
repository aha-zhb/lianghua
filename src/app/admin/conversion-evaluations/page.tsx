import { ConversionEvaluationCenter } from "@/app/admin/conversion-evaluations/ConversionEvaluationCenter";
import { AdminLoginRequired, AdminShell } from "@/app/admin/AdminShell";
import { CONVERSION_EVAL_TEST_SETS, listConversionEvalRuns } from "@/server/ai/conversion-evaluation";
import { getAdminPageContext } from "@/app/admin/admin-page";
import { isLocalConversionEvaluationEnabled } from "@/server/env";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ConversionEvaluationsPage() {
  if (!isLocalConversionEvaluationEnabled()) notFound();
  const context = await getAdminPageContext();
  if (!context) return <AdminLoginRequired />;

  const testSet = CONVERSION_EVAL_TEST_SETS[0];
  const runs = await listConversionEvalRuns(testSet.id);

  return (
    <AdminShell active="conversion-evaluations" adminPhone={context.user.phone}>
      <ConversionEvaluationCenter initialRuns={runs.map(serializeRun)} testSets={CONVERSION_EVAL_TEST_SETS.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        caseCount: item.cases.length
      }))} />
    </AdminShell>
  );
}

function serializeRun(run: Awaited<ReturnType<typeof listConversionEvalRuns>>[number]) {
  return {
    id: run.id,
    testSetId: run.testSetId,
    skillVersion: run.skillVersion,
    model: run.model,
    status: run.status,
    totalScore: run.totalScore,
    passCount: run.passCount,
    warnCount: run.warnCount,
    blockCount: run.blockCount,
    createdAt: run.createdAt.toISOString(),
    caseResults: run.caseResults.map((item) => ({
      id: item.id,
      caseName: item.caseName,
      targetPlatform: item.targetPlatform,
      score: item.score,
      status: item.status,
      issues: item.issues
    }))
  };
}
