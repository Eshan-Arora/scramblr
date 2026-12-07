-- The receipt, row change, and any restored parent commit together.
CREATE TABLE receipts (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, op TEXT NOT NULL,
 kind TEXT NOT NULL, entity TEXT NOT NULL, action TEXT NOT NULL, payload TEXT,
 UNIQUE(owner, op)
);
CREATE TABLE records (
 owner TEXT NOT NULL, kind TEXT NOT NULL, entity TEXT NOT NULL, body TEXT NOT NULL,
 deleted INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL,
 PRIMARY KEY(owner,kind,entity)
);
CREATE INDEX changes ON records(owner,revision,kind,entity);
CREATE INDEX session_names ON records(owner,json_extract(body,'$.name')) WHERE kind='session' AND deleted=0;
CREATE TRIGGER apply_operation AFTER INSERT ON receipts BEGIN
 UPDATE records SET deleted=0,revision=NEW.seq
 WHERE owner=NEW.owner AND kind='session' AND entity=json_extract(NEW.payload,'$.sessionId') AND deleted=1
 AND NEW.kind='solve' AND NEW.action='create'
 AND NOT EXISTS (SELECT 1 FROM records WHERE owner=NEW.owner AND kind='solve' AND entity=NEW.entity);
 INSERT OR IGNORE INTO records(owner,kind,entity,body,revision)
 SELECT NEW.owner,NEW.kind,NEW.entity,
 CASE WHEN NEW.kind='session' THEN json_set(NEW.payload,'$.name',(
   WITH RECURSIVE names(n,candidate) AS (
    SELECT 0,json_extract(NEW.payload,'$.name')
    UNION ALL SELECT n+1,json_extract(NEW.payload,'$.name') || ' (' || (n+1) || ')' FROM names
    WHERE EXISTS(SELECT 1 FROM records WHERE owner=NEW.owner AND kind='session' AND deleted=0 AND json_extract(body,'$.name')=candidate)
   ) SELECT candidate FROM names ORDER BY n DESC LIMIT 1
 )) ELSE NEW.payload END,NEW.seq WHERE NEW.action='create';
 UPDATE records SET body=json_patch(body,NEW.payload),revision=NEW.seq
 WHERE owner=NEW.owner AND kind=NEW.kind AND entity=NEW.entity AND deleted=0 AND NEW.action='edit';
 UPDATE records SET deleted=1,revision=NEW.seq WHERE owner=NEW.owner AND kind=NEW.kind AND entity=NEW.entity AND NEW.action='delete';
 UPDATE receipts SET payload=NULL WHERE seq=NEW.seq;
END;
