-- Add instantBook flag to Gig for one-tap reserve.
ALTER TABLE "Gig" ADD COLUMN IF NOT EXISTS "instantBook" BOOLEAN DEFAULT false;
