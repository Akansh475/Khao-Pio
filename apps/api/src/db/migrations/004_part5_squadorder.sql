-- Part 5: SquadOrder Group Food Ordering, Restaurant Menus, Shared Carts & Delivery Tracking

CREATE TABLE IF NOT EXISTS restaurant_menu_categories (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT rmc_name_not_blank CHECK (length(trim(name)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_rmc_restaurant_sort
  ON restaurant_menu_categories (restaurant_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS restaurant_menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES restaurant_menu_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  image_url TEXT,
  is_vegetarian BOOLEAN NOT NULL DEFAULT false,
  is_vegan BOOLEAN NOT NULL DEFAULT false,
  dietary_labels TEXT[] NOT NULL DEFAULT '{}',
  allergens TEXT[] NOT NULL DEFAULT '{}',
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_demo_data BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT rmi_name_not_blank CHECK (length(trim(name)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_rmi_restaurant_category
  ON restaurant_menu_items (restaurant_id, category_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS menu_item_customizations (
  id TEXT PRIMARY KEY,
  menu_item_id TEXT NOT NULL REFERENCES restaurant_menu_items(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL,
  option_name TEXT NOT NULL,
  price_delta NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
  is_required BOOLEAN NOT NULL DEFAULT false,
  max_selections INTEGER NOT NULL DEFAULT 1 CHECK (max_selections >= 1),
  is_available BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_mic_menu_item
  ON menu_item_customizations (menu_item_id);

CREATE TABLE IF NOT EXISTS group_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL,
  restaurant_snapshot JSONB NOT NULL,
  title TEXT NOT NULL,
  order_deadline TIMESTAMPTZ NOT NULL,
  fulfillment_type TEXT NOT NULL DEFAULT 'DELIVERY'
    CHECK (fulfillment_type IN ('DELIVERY', 'PICKUP')),
  delivery_address TEXT NOT NULL DEFAULT '',
  max_individual_budget NUMERIC(10, 2)
    CHECK (max_individual_budget IS NULL OR max_individual_budget >= 0),
  instructions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'OPEN', 'LOCKED', 'PLACED', 'COMPLETED', 'CANCELLED')),
  locked_at TIMESTAMPTZ,
  placed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT group_orders_title_not_blank CHECK (length(trim(title)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_group_orders_group_created
  ON group_orders (group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_group_orders_status_deadline
  ON group_orders (status, order_deadline);

CREATE TABLE IF NOT EXISTS order_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  budget_limit NUMERIC(10, 2) CHECK (budget_limit IS NULL OR budget_limit >= 0),
  is_ready BOOLEAN NOT NULL DEFAULT false,
  notes TEXT NOT NULL DEFAULT '',
  CONSTRAINT order_participants_unique UNIQUE (order_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_order_participants_order
  ON order_participants (order_id);
CREATE INDEX IF NOT EXISTS idx_order_participants_user
  ON order_participants (user_id);

CREATE TABLE IF NOT EXISTS order_cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES order_participants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  customization_total NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (customization_total >= 0),
  quantity INTEGER NOT NULL CHECK (quantity >= 1 AND quantity <= 50),
  special_instructions TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_cart_items_order_user
  ON order_cart_items (order_id, user_id);
CREATE INDEX IF NOT EXISTS idx_order_cart_items_participant
  ON order_cart_items (participant_id);

CREATE TABLE IF NOT EXISTS order_cart_item_customizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_item_id UUID NOT NULL REFERENCES order_cart_items(id) ON DELETE CASCADE,
  customization_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  option_name TEXT NOT NULL,
  price_delta NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price_delta >= 0)
);

CREATE INDEX IF NOT EXISTS idx_ocic_cart_item
  ON order_cart_item_customizations (cart_item_id);

CREATE TABLE IF NOT EXISTS order_cost_breakdowns (
  order_id UUID PRIMARY KEY REFERENCES group_orders(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'USD',
  item_subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (item_subtotal >= 0),
  estimated_tax NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (estimated_tax >= 0),
  estimated_delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (estimated_delivery_fee >= 0),
  packaging_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (packaging_fee >= 0),
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  final_estimated_total NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (final_estimated_total >= 0),
  participant_count INTEGER NOT NULL DEFAULT 0 CHECK (participant_count >= 0),
  is_estimate BOOLEAN NOT NULL DEFAULT true,
  is_demo_estimate BOOLEAN NOT NULL DEFAULT true,
  assumptions TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL
    CHECK (to_status IN ('DRAFT', 'OPEN', 'LOCKED', 'PLACED', 'COMPLETED', 'CANCELLED')),
  changed_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order
  ON order_status_history (order_id, created_at ASC);

CREATE TABLE IF NOT EXISTS delivery_tracking_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
  stage TEXT NOT NULL
    CHECK (
      stage IN (
        'ORDER_CONFIRMED',
        'PREPARING',
        'PACKED',
        'DISPATCHED',
        'OUT_FOR_DELIVERY',
        'READY_FOR_PICKUP',
        'DELIVERED',
        'COMPLETED',
        'CANCELLED'
      )
    ),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_demo_tracking BOOLEAN NOT NULL DEFAULT true,
  provider_tracking_ref TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_tracking_order
  ON delivery_tracking_events (order_id, occurred_at ASC);
