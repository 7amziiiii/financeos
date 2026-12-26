ALTER TABLE "employee" ADD COLUMN "commitment_id" uuid;--> statement-breakpoint
ALTER TABLE "payroll_item" ADD COLUMN "currency" varchar(5);--> statement-breakpoint
ALTER TABLE "receivable" ADD COLUMN "settled_externally" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_commitment_id_commitment_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Fill the new column only: a paid row takes its payment's currency, an unpaid one the employee's.
UPDATE "payroll_item" AS i SET "currency" = COALESCE(
	(SELECT t."currency" FROM "transaction" AS t WHERE t."id" = i."transaction_id"),
	(SELECT e."currency" FROM "employee" AS e WHERE e."id" = i."employee_id")
);
