-- Carton packaging: three new product image roles (carton = front packshot used on cards, menu, cart; carton-angle = hero and colour blocks;
-- sachets = the loose sachets). The old roles stay valid so existing rows and images added in the admin keep working.
-- SQLite cannot ALTER a CHECK, so the documented "relax a CHECK" procedure is used (same as migration 0008).
PRAGMA writable_schema = ON;
UPDATE sqlite_schema
   SET sql = replace(sql, '''ingredients'',''extra'')', '''ingredients'',''extra'',''carton'',''carton-angle'',''sachets'')')
 WHERE type = 'table' AND name = 'product_images' AND sql LIKE '%''ingredients'',''extra'')%';
PRAGMA writable_schema = OFF;
CREATE TABLE _schema_reload (x INTEGER);
DROP TABLE _schema_reload;
