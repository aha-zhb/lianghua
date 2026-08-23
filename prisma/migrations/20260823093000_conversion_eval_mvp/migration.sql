CREATE TABLE "conversion_eval_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "test_set_id" VARCHAR(80) NOT NULL,
    "skill_version" VARCHAR(80) NOT NULL,
    "model" VARCHAR(120),
    "status" VARCHAR(20) NOT NULL,
    "total_score" DOUBLE PRECISION,
    "pass_count" INTEGER NOT NULL DEFAULT 0,
    "warn_count" INTEGER NOT NULL DEFAULT 0,
    "block_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "conversion_eval_runs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "conversion_eval_case_results" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "run_id" UUID NOT NULL,
    "case_id" VARCHAR(80) NOT NULL,
    "case_name" VARCHAR(160) NOT NULL,
    "target_platform" VARCHAR(80) NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "issues" JSONB,
    "generated_code_sha" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "conversion_eval_case_results_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "conversion_eval_case_results_run_id_case_id_key"
  ON "conversion_eval_case_results"("run_id", "case_id");
CREATE INDEX "conversion_eval_runs_test_set_id_created_at_idx"
  ON "conversion_eval_runs"("test_set_id", "created_at");
CREATE INDEX "conversion_eval_case_results_run_id_created_at_idx"
  ON "conversion_eval_case_results"("run_id", "created_at");

ALTER TABLE "conversion_eval_case_results"
  ADD CONSTRAINT "conversion_eval_case_results_run_id_fkey"
  FOREIGN KEY ("run_id") REFERENCES "conversion_eval_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
