-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Property" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL DEFAULT '',
    "capacity" INTEGER NOT NULL DEFAULT 2,
    "checkInTime" TEXT NOT NULL DEFAULT '16:00',
    "checkOutTime" TEXT NOT NULL DEFAULT '11:00',
    "airbnbCommission" REAL NOT NULL DEFAULT 15,
    "bookingCommission" REAL NOT NULL DEFAULT 17,
    "cleaningFee" REAL NOT NULL DEFAULT 0,
    "basePrice" REAL NOT NULL DEFAULT 110,
    "minPrice" REAL NOT NULL DEFAULT 70,
    "maxPrice" REAL NOT NULL DEFAULT 170,
    "weekendPct" REAL NOT NULL DEFAULT 15,
    "monthPcts" TEXT NOT NULL DEFAULT '[-10,-10,0,5,10,15,30,30,10,0,-10,0]',
    "lastMinuteDays" INTEGER NOT NULL DEFAULT 14,
    "lastMinutePct" REAL NOT NULL DEFAULT 20,
    "orphanPct" REAL NOT NULL DEFAULT 10,
    "bookingMarkupPct" REAL NOT NULL DEFAULT 0,
    "targetOccupancy" REAL NOT NULL DEFAULT 75,
    "priceEvents" TEXT NOT NULL DEFAULT '[]',
    "exportTokenAirbnb" TEXT NOT NULL,
    "exportTokenBooking" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Property" ("address", "airbnbCommission", "bookingCommission", "capacity", "checkInTime", "checkOutTime", "cleaningFee", "createdAt", "exportTokenAirbnb", "exportTokenBooking", "id", "name") SELECT "address", "airbnbCommission", "bookingCommission", "capacity", "checkInTime", "checkOutTime", "cleaningFee", "createdAt", "exportTokenAirbnb", "exportTokenBooking", "id", "name" FROM "Property";
DROP TABLE "Property";
ALTER TABLE "new_Property" RENAME TO "Property";
CREATE UNIQUE INDEX "Property_exportTokenAirbnb_key" ON "Property"("exportTokenAirbnb");
CREATE UNIQUE INDEX "Property_exportTokenBooking_key" ON "Property"("exportTokenBooking");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
