-- Application fees are discontinued: athletes pay only the agency fee (a share of the total value) once awarded.
UPDATE "scholarship_programs"
SET "feeType" = 'NONE', "feeFlatInr" = 0, "feePercentBps" = 0, "feeMinInr" = 0, "feeMaxInr" = 0, "feeRefundableOnRejection" = false
WHERE "feeType" <> 'NONE' OR "feeFlatInr" <> 0 OR "feePercentBps" <> 0;
