-- CreateTable
CREATE TABLE "Order" (
    "reference" TEXT NOT NULL PRIMARY KEY,
    "customerName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "receivedOn" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "stageSince" TEXT NOT NULL,
    "neededBy" TEXT,
    "heldFrom" TEXT,
    "holdReason" TEXT
);

-- CreateTable
CREATE TABLE "OrderHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderReference" TEXT NOT NULL,
    "at" DATETIME NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStage" TEXT NOT NULL,
    "toStage" TEXT NOT NULL,
    "reason" TEXT,
    CONSTRAINT "OrderHistory_orderReference_fkey" FOREIGN KEY ("orderReference") REFERENCES "Order" ("reference") ON DELETE CASCADE ON UPDATE CASCADE
);
