INSERT OR IGNORE INTO units (id, name, short_name, created_at, updated_at)
VALUES
  (1, 'Piece', 'pc', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (2, 'Kilogram', 'kg', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (3, 'Litre', 'ltr', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (4, 'Pack', 'pack', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (5, 'Box', 'box', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO categories (id, name, description, created_at, updated_at)
VALUES
  (1, 'Groceries', 'Daily essentials and packaged food', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (2, 'Beverages', 'Soft drinks, water, tea, and juices', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (3, 'Home Care', 'Cleaning and household products', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (4, 'Stationery', 'School and office supplies', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (5, 'Personal Care', 'Soap, shampoo, and hygiene items', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
