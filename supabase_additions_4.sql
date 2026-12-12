-- Run this after the first four schema/additions files.
-- Stores the presentation group for each student's presentation result.

ALTER TABLE presentation_marks
  ADD COLUMN presentation_group TEXT;
