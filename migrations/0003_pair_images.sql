-- A stable R2 key per pair. A writer reserves the larger of the old and
-- incoming size until the object write and metadata commit have completed.
CREATE TABLE pair_images (
  owner TEXT NOT NULL, pair TEXT NOT NULL,
  reserved INTEGER NOT NULL CHECK (reserved BETWEEN 0 AND 100000),
  lease TEXT, expires INTEGER NOT NULL,
  PRIMARY KEY (owner,pair)
);
CREATE TABLE image_usage (
  scope TEXT PRIMARY KEY,
  bytes INTEGER NOT NULL,
  CONSTRAINT image_storage_quota CHECK (bytes BETWEEN 0 AND
    CASE WHEN scope='*' THEN 8000000000 ELSE 50000000 END)
);
CREATE TRIGGER reserve_new AFTER INSERT ON pair_images BEGIN
  INSERT INTO image_usage(scope,bytes) VALUES ('*',NEW.reserved),(NEW.owner,NEW.reserved)
  ON CONFLICT(scope) DO UPDATE SET bytes=bytes+excluded.bytes;
END;
CREATE TRIGGER resize_reservation AFTER UPDATE OF reserved ON pair_images
WHEN NEW.reserved != OLD.reserved BEGIN
  UPDATE image_usage SET bytes=bytes+NEW.reserved-OLD.reserved WHERE scope IN ('*',NEW.owner);
END;
CREATE TABLE image_traffic (
  scope TEXT NOT NULL, operation TEXT NOT NULL, day TEXT NOT NULL, total INTEGER NOT NULL,
  PRIMARY KEY(scope,operation),
  CONSTRAINT image_daily_quota CHECK (total <= CASE
    WHEN operation='read' THEN 250000
    WHEN scope='*' THEN 20000 ELSE 600 END)
);
-- Keep just the latest revision per pair, including removal tombstones.
CREATE TABLE image_changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL, pair TEXT NOT NULL, version TEXT NOT NULL, bytes INTEGER NOT NULL,
  UNIQUE (owner,pair)
);
CREATE INDEX image_cursor ON image_changes(owner,seq);
