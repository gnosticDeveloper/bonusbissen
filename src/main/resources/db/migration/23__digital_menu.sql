-- Digital menu. Each storefront owns its own menu: sections (e.g. "Comidas") hold categories
-- (e.g. "Pizzas"), which hold items (dishes). An item can have option groups ("Tamaño", "Extras"),
-- each with options that may add to the price. min_select/max_select on a group cover every shape:
-- 1/1 is a required single choice, 0/N optional extras, 1/2 "choose up to two, at least one".
-- There is no menu table: the storefront is the menu. The owning organization is reachable through
-- storefront_id, which is what every admin lookup scopes by. Everything cascades downwards so a
-- section can be removed in one statement; storefronts themselves are only ever deactivated.
-- Copying a menu to another storefront is a deep clone done in the service, not a shared reference.
CREATE TABLE IF NOT EXISTS menu_sections (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storefront_id UUID         NOT NULL REFERENCES storefronts(id) ON DELETE CASCADE,
    name          VARCHAR(120) NOT NULL,
    position      INT          NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_menu_sections_storefront_id ON menu_sections(storefront_id);

CREATE TABLE IF NOT EXISTS menu_categories (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID         NOT NULL REFERENCES menu_sections(id) ON DELETE CASCADE,
    name       VARCHAR(120) NOT NULL,
    position   INT          NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_menu_categories_section_id ON menu_categories(section_id);

CREATE TABLE IF NOT EXISTS menu_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID          NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
    name        VARCHAR(160)  NOT NULL,
    description TEXT,
    price       DECIMAL(12,2) NOT NULL CHECK (price >= 0),
    available   BOOLEAN       NOT NULL DEFAULT TRUE,
    position    INT           NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_menu_items_category_id ON menu_items(category_id);

CREATE TABLE IF NOT EXISTS menu_option_groups (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id    UUID         NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    name       VARCHAR(120) NOT NULL,
    min_select INT          NOT NULL DEFAULT 0 CHECK (min_select >= 0),
    max_select INT          NOT NULL DEFAULT 1 CHECK (max_select >= 1),
    position   INT          NOT NULL DEFAULT 0,
    CHECK (max_select >= min_select)
);
CREATE INDEX IF NOT EXISTS idx_menu_option_groups_item_id ON menu_option_groups(item_id);

CREATE TABLE IF NOT EXISTS menu_options (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id    UUID          NOT NULL REFERENCES menu_option_groups(id) ON DELETE CASCADE,
    name        VARCHAR(120)  NOT NULL,
    price_delta DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
    available   BOOLEAN       NOT NULL DEFAULT TRUE,
    position    INT           NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_menu_options_group_id ON menu_options(group_id);
