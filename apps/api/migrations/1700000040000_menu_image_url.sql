-- Optional photo for a menu item. Submitter pastes a URL (Wikimedia / their own
-- upload). Engine doesn't care about content; UI just renders the image if set.
ALTER TABLE menu_items
  ADD COLUMN image_url text;
