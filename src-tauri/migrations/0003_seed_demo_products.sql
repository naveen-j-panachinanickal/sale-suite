INSERT OR IGNORE INTO products (
  id,
  name,
  sku,
  barcode,
  category_id,
  unit_id,
  purchase_price,
  selling_price,
  reorder_level,
  current_stock,
  is_active,
  notes,
  created_at,
  updated_at
)
VALUES
  (1, 'Sunflower Oil 5L', 'OIL-5L-001', '890100000001', 2, 3, 540, 625, 8, 24, 1, 'Popular household cooking oil', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (2, 'Premium Rice 25kg', 'RICE-25-001', '890100000002', 1, 2, 1180, 1350, 6, 18, 1, 'Fast moving staple item', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (3, 'Detergent Pack', 'HOME-DET-01', '890100000003', 3, 4, 95, 130, 12, 40, 1, 'Standard monthly purchase item', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (4, 'Notebook Pack', 'STAT-NB-01', '890100000004', 4, 4, 60, 95, 15, 32, 1, 'School and office stationery', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (5, 'Tea Box Family Pack', 'GROC-TEA-01', '890100000005', 1, 5, 180, 240, 10, 20, 1, 'Good margin repeat-purchase item', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO inventory_movements (
  id,
  product_id,
  movement_type,
  quantity_change,
  stock_before,
  stock_after,
  reference_type,
  reference_id,
  notes,
  created_at
)
VALUES
  (1, 1, 'opening_stock', 24, 0, 24, 'manual_adjustment', NULL, 'Demo opening stock seed', CURRENT_TIMESTAMP),
  (2, 2, 'opening_stock', 18, 0, 18, 'manual_adjustment', NULL, 'Demo opening stock seed', CURRENT_TIMESTAMP),
  (3, 3, 'opening_stock', 40, 0, 40, 'manual_adjustment', NULL, 'Demo opening stock seed', CURRENT_TIMESTAMP),
  (4, 4, 'opening_stock', 32, 0, 32, 'manual_adjustment', NULL, 'Demo opening stock seed', CURRENT_TIMESTAMP),
  (5, 5, 'opening_stock', 20, 0, 20, 'manual_adjustment', NULL, 'Demo opening stock seed', CURRENT_TIMESTAMP);
