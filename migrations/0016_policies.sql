-- Policy pages (shipping, returns, privacy, terms, cookies, health & safety, contact) and custom pages, editable in the admin.
-- body is Markdown-style text (headings, bold, bullet lists, links) with {placeholders}; it is turned into safe HTML when the page is shown.
-- Default pages are inserted by the app only when their slug does not exist yet, so a later deploy never overwrites an edit.
CREATE TABLE policy_pages (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  builtin INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  draft_review INTEGER NOT NULL DEFAULT 0,   -- 1 = a seeded draft nobody has marked as reviewed yet (admin only)
  sort INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))  -- "last updated": set when the text is saved
);

-- The last 10 saves of each page (newest first), for the restore button.
CREATE TABLE policy_versions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES policy_pages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  saved_by TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX policy_versions_page ON policy_versions(page_id, created_at);

-- Messages from the contact form (name, phone, message). Nothing is emailed.
CREATE TABLE contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX contact_messages_created ON contact_messages(created_at);
