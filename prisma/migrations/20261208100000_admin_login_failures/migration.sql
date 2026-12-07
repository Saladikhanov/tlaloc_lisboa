-- Feature 014: failed admin sign-ins, used to rate limit password guessing. Additive only.
CREATE TABLE "AdminLoginFailure" (
    "id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminLoginFailure_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminLoginFailure_ip_createdAt_idx" ON "AdminLoginFailure"("ip", "createdAt");
CREATE INDEX "AdminLoginFailure_username_createdAt_idx" ON "AdminLoginFailure"("username", "createdAt");
