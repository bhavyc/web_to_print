-- ============================================================================
-- Digital Heroes Web-to-Print Platform — Seed Data
-- 6 Divisions, Parameter-Driven Products, Templates (with Fitting Rules) & Gallery
-- ============================================================================

-- 1. Six Print Divisions (§01, §04)
INSERT INTO public.divisions (id, slug, name, tagline, description, accent_color, badge_code, sort_order)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'labels-stickers', 'Labels & Stickers', 'Die-cut, roll & weatherproof vinyl', 'Parameter-sized adhesive runs from boutique packaging seals to industrial chemical-resistant decals.', '#2D6A4F', 'DIV-01', 1),
  ('11111111-1111-4111-8111-111111111102', 'race-event-numbers', 'Race & Event Numbers', 'CSV variable-data Tyvek bibs', 'Automated per-runner numbering with shrink-to-fit athlete names, sponsor headers, and category colour bars.', '#B97A3D', 'DIV-02', 2),
  ('11111111-1111-4111-8111-111111111103', 'mtb-boards', 'MTB Boards', 'Enduro & downhill handlebar plates', 'High-impact polypropylene plates with zip-tie punch zones, bold race digits, and batch CSV merge.', '#1F4E5F', 'DIV-03', 3),
  ('11111111-1111-4111-8111-111111111104', 'stamps', 'Stamps', 'Self-inking & brass-mount impressions', 'Precision laser-engraved rubber dies sized to your exact impression footprint.', '#5A4A42', 'DIV-04', 4),
  ('11111111-1111-4111-8111-111111111105', 'trophies', 'Trophies', 'Custom-engraved timber & acrylic awards', 'Architectural awards with variable recipient engraving and precision laser-etched plaques.', '#8C5E3C', 'DIV-05', 5),
  ('11111111-1111-4111-8111-111111111106', 'laser-cut-work', 'Laser-Cut Work', 'Bespoke architectural & maker fabrication', 'Custom-dimensioned acrylic, birch ply, and anodised aluminium panels cut to the millimetre.', '#2B3A42', 'DIV-06', 6)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  tagline = EXCLUDED.tagline,
  description = EXCLUDED.description,
  accent_color = EXCLUDED.accent_color,
  sort_order = EXCLUDED.sort_order;

-- 2. Parameter-Driven Products (§04 — One flexible product per range, zero SKU bloat)
INSERT INTO public.products (
  id, division_id, slug, name, summary,
  base_setup_fee, rate_per_sq_cm, min_unit_price,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm,
  default_width_mm, default_height_mm, bleed_mm, safe_margin_mm, dpi,
  supported_orientations, materials, finishes, quantity_presets, volume_tiers,
  supports_csv_merge, vat_rate, xero_account_code
)
VALUES
  (
    '22222222-2222-4222-8222-222222222101',
    '11111111-1111-4111-8111-111111111101',
    'custom-vinyl-labels',
    'Custom Parameter Vinyl Labels',
    'Dynamic-dimension waterproof vinyl labels & die-cut stickers with UV laminate options.',
    12.00, 0.00850, 0.18,
    25, 400, 25, 400, 90, 60, 3.0, 4.0, 300,
    ARRAY['landscape', 'portrait'],
    '[
      {"id":"matte-vinyl","name":"Matte Polymeric Vinyl","description":"7-year outdoor waterproof, low-glare finish","multiplier":1.0},
      {"id":"gloss-vinyl","name":"High-Gloss Cast Vinyl","description":"Vibrant colour pop with permanent acrylic adhesive","multiplier":1.08},
      {"id":"kraft-paper","name":"Textured Kraft Estate","description":"Warm natural fibre stock for artisan packaging","multiplier":1.15},
      {"id":"clear-bopp","name":"Crystal Clear BOPP","description":"No-label transparent look on glass & tins","multiplier":1.22}
    ]'::jsonb,
    '[
      {"id":"kiss-cut","name":"Kiss-Cut on Sheets","extra_per_unit":0.0,"setup_extra":0.0},
      {"id":"die-cut","name":"Individual Die-Cut Singles","extra_per_unit":0.06,"setup_extra":6.0},
      {"id":"uv-laminate","name":"Scuff-Proof UV Overlaminate","extra_per_unit":0.09,"setup_extra":4.0}
    ]'::jsonb,
    ARRAY[50, 100, 250, 500, 1000],
    '[
      {"min_qty":50,"discount_pct":0},
      {"min_qty":100,"discount_pct":15},
      {"min_qty":250,"discount_pct":25},
      {"min_qty":500,"discount_pct":35},
      {"min_qty":1000,"discount_pct":45}
    ]'::jsonb,
    TRUE, 0.2000, '201'
  ),
  (
    '22222222-2222-4222-8222-222222222102',
    '11111111-1111-4111-8111-111111111102',
    'tyvek-race-bibs',
    'Tyvek Race & Event Bibs',
    'Tear-proof waterproof event bibs with automated CSV variable-data merge per athlete.',
    18.00, 0.00420, 0.45,
    140, 260, 100, 220, 210, 150, 3.0, 8.0, 300,
    ARRAY['landscape', 'portrait'],
    '[
      {"id":"tyvek-105","name":"DuPont Tyvek 105gsm","description":"Tear-proof, sweat-proof, pin-ready marathon standard","multiplier":1.0},
      {"id":"pretex-120","name":"Pretex Synthetic 120gsm","description":"Ultra-crisp ink density for timing-chip events","multiplier":1.18},
      {"id":"recycled-waterproof","name":"EcoPoly Tear-Resistant","description":"100% recyclable synthetic bib stock","multiplier":1.12}
    ]'::jsonb,
    '[
      {"id":"corner-holes","name":"4x Corner Pin Eyelets","extra_per_unit":0.04,"setup_extra":0.0},
      {"id":"perf-strip","name":"Bottom Tear-Off Baggage Strip","extra_per_unit":0.12,"setup_extra":10.0},
      {"id":"rfid-ready","name":"RFID Foam Backing Spacer","extra_per_unit":0.35,"setup_extra":12.0}
    ]'::jsonb,
    ARRAY[50, 100, 250, 500, 1000],
    '[
      {"min_qty":50,"discount_pct":0},
      {"min_qty":100,"discount_pct":12},
      {"min_qty":250,"discount_pct":22},
      {"min_qty":500,"discount_pct":32},
      {"min_qty":1000,"discount_pct":42}
    ]'::jsonb,
    TRUE, 0.2000, '202'
  ),
  (
    '22222222-2222-4222-8222-222222222103',
    '11111111-1111-4111-8111-111111111103',
    'mtb-enduro-plate',
    'Enduro & DH MTB Number Board',
    'High-impact flexible PP handlebar plates with pre-punched zip-tie slots & CSV rider merge.',
    22.00, 0.00680, 1.10,
    150, 240, 140, 230, 195, 185, 3.0, 10.0, 300,
    ARRAY['portrait', 'landscape'],
    '[
      {"id":"pp-08mm","name":"0.8mm Flexible Polypropylene","description":"Shatter-proof trail flex, mud-washable","multiplier":1.0},
      {"id":"pp-12mm","name":"1.2mm Heavy DH Composite","description":"Rigid downhill race spec with anti-glare coat","multiplier":1.28}
    ]'::jsonb,
    '[
      {"id":"zip-slots","name":"3x Reinforced Zip-Tie Slots","extra_per_unit":0.0,"setup_extra":0.0},
      {"id":"matte-armor","name":"Anti-Roost Matte Armor Coat","extra_per_unit":0.22,"setup_extra":5.0}
    ]'::jsonb,
    ARRAY[25, 50, 100, 250, 500],
    '[
      {"min_qty":25,"discount_pct":0},
      {"min_qty":100,"discount_pct":15},
      {"min_qty":250,"discount_pct":26},
      {"min_qty":500,"discount_pct":36}
    ]'::jsonb,
    TRUE, 0.2000, '203'
  ),
  (
    '22222222-2222-4222-8222-222222222104',
    '11111111-1111-4111-8111-111111111104',
    'precision-industrial-stamp',
    'Precision Laser-Engraved Stamp',
    'High-density 600 DPI vulcanised rubber dies mounted on self-inking or solid beech blocks.',
    14.00, 0.28000, 9.50,
    20, 140, 15, 100, 65, 30, 1.5, 3.0, 300,
    ARRAY['landscape', 'portrait'],
    '[
      {"id":"self-ink-black","name":"Heavy-Duty Self-Inking (Black)","description":"Integrated ink pad rated for 10,000+ crisp hits","multiplier":1.0},
      {"id":"self-ink-green","name":"Heavy-Duty Self-Inking (Forest Ink)","description":"Archival forest green pigment cartridge","multiplier":1.05},
      {"id":"beech-rocker","name":"Turned Beechwood Hand Mount","description":"Classic packaging & kraft-box rocker mount","multiplier":0.88}
    ]'::jsonb,
    '[
      {"id":"standard-die","name":"Standard 600dpi Vulcanised Die","extra_per_unit":0.0,"setup_extra":0.0},
      {"id":"spare-pad","name":"Include Replacement Ink Cartridge","extra_per_unit":3.5,"setup_extra":0.0}
    ]'::jsonb,
    ARRAY[1, 5, 10, 25, 50],
    '[
      {"min_qty":1,"discount_pct":0},
      {"min_qty":5,"discount_pct":10},
      {"min_qty":10,"discount_pct":18},
      {"min_qty":25,"discount_pct":28},
      {"min_qty":50,"discount_pct":35}
    ]'::jsonb,
    FALSE, 0.2000, '204'
  ),
  (
    '22222222-2222-4222-8222-222222222105',
    '11111111-1111-4111-8111-111111111105',
    'architectural-award-trophy',
    'Architectural Laser-Etched Trophy',
    'Custom-dimensioned walnut, bamboo & brushed acrylic awards with variable winner merge.',
    25.00, 0.14500, 14.00,
    80, 260, 100, 340, 130, 190, 2.0, 8.0, 300,
    ARRAY['portrait', 'landscape'],
    '[
      {"id":"walnut-acrylic","name":"American Walnut + Matte Acrylic","description":"Oiled hardwood base with 10mm frosted black acrylic","multiplier":1.0},
      {"id":"brushed-brass-slate","name":"Brushed Brass on Honed Slate","description":"Executive heavyweight podium plaque","multiplier":1.42},
      {"id":"bamboo-eco","name":"Carbonised Bamboo Monolith","description":"Sustainably milled race podium award","multiplier":0.92}
    ]'::jsonb,
    '[
      {"id":"deep-etch","name":"Deep Fibre-Laser Etch + Gold Infill","extra_per_unit":2.5,"setup_extra":8.0},
      {"id":"uv-crest","name":"Full-Colour UV Crest Overprint","extra_per_unit":1.8,"setup_extra":6.0}
    ]'::jsonb,
    ARRAY[1, 5, 15, 30, 100],
    '[
      {"min_qty":1,"discount_pct":0},
      {"min_qty":5,"discount_pct":10},
      {"min_qty":15,"discount_pct":18},
      {"min_qty":30,"discount_pct":26},
      {"min_qty":100,"discount_pct":34}
    ]'::jsonb,
    TRUE, 0.2000, '205'
  ),
  (
    '22222222-2222-4222-8222-222222222106',
    '11111111-1111-4111-8111-111111111106',
    'bespoke-laser-cut-panel',
    'Bespoke Laser-Cut Fabrication',
    'Millimetre-accurate CNC laser cutting & surface engraving for signage, tags & industrial plates.',
    20.00, 0.03200, 2.50,
    40, 600, 40, 450, 200, 120, 2.0, 6.0, 300,
    ARRAY['landscape', 'portrait'],
    '[
      {"id":"cast-acrylic-3mm","name":"3mm Cast Matte Acrylic","description":"Clean flame-polished kerf, indoor/outdoor rated","multiplier":1.0},
      {"id":"birch-ply-4mm","name":"4mm Baltic Birch Plywood","description":"Architectural laser-grade grain with crisp dark score","multiplier":0.85},
      {"id":"anodised-alu-15mm","name":"1.5mm Black Anodised Aluminium","description":"Industrial machine faceplate with high-contrast white etch","multiplier":1.55}
    ]'::jsonb,
    '[
      {"id":"mounting-holes","name":"4x Corner 4mm Mounting Bores","extra_per_unit":0.35,"setup_extra":0.0},
      {"id":"3m-backing","name":"3M 467MP Industrial Adhesive Backing","extra_per_unit":0.85,"setup_extra":4.0}
    ]'::jsonb,
    ARRAY[5, 25, 50, 100, 250],
    '[
      {"min_qty":5,"discount_pct":0},
      {"min_qty":25,"discount_pct":12},
      {"min_qty":100,"discount_pct":22},
      {"min_qty":250,"discount_pct":32}
    ]'::jsonb,
    TRUE, 0.2000, '206'
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  summary = EXCLUDED.summary,
  materials = EXCLUDED.materials,
  finishes = EXCLUDED.finishes,
  volume_tiers = EXCLUDED.volume_tiers,
  supports_csv_merge = EXCLUDED.supports_csv_merge;

-- 3. Templates with Per-Placeholder Fitting Rules (§04, §06, §07)
INSERT INTO public.templates (id, product_id, name, category, background_color, accent_color, schema_json)
VALUES
  (
    '33333333-3333-4333-8333-333333333101',
    '22222222-2222-4222-8222-222222222101',
    'Atelier Botanical Batch Seal',
    'Packaging',
    '#FAF8F5',
    '#2D6A4F',
    '{
      "placeholders": [
        {"id":"brand","label":"Brand Heading","type":"text","x_pct":8,"y_pct":14,"w_pct":84,"h_pct":22,"default_text":"ATELIER BOTANICALS","font_family":"Space Grotesk","min_font_size":10,"max_font_size":28,"min_tracking":-1.2,"max_tracking":3,"shrink_to_fit":true,"color":"#111315","align":"center","rotation":0},
        {"id":"product_name","label":"SKU / Variant","type":"text","x_pct":10,"y_pct":42,"w_pct":80,"h_pct":20,"default_text":"Cold-Pressed Cedar & Bergamot","font_family":"Inter","min_font_size":8,"max_font_size":18,"min_tracking":-0.8,"max_tracking":1.5,"shrink_to_fit":true,"color":"#2D6A4F","align":"center","rotation":0},
        {"id":"batch","label":"Batch / Net Vol","type":"text","x_pct":12,"y_pct":70,"w_pct":76,"h_pct":16,"default_text":"BATCH 042 · 250ML · LONDON","font_family":"JetBrains Mono","min_font_size":7,"max_font_size":13,"min_tracking":-0.5,"max_tracking":2,"shrink_to_fit":true,"color":"#5A5A58","align":"center","rotation":0}
      ]
    }'::jsonb
  ),
  (
    '33333333-3333-4333-8333-333333333102',
    '22222222-2222-4222-8222-222222222102',
    'Alpine Ultra Marathon Bib',
    'Endurance CSV',
    '#FFFFFF',
    '#B97A3D',
    '{
      "placeholders": [
        {"id":"event_title","label":"Event Header","type":"text","x_pct":6,"y_pct":8,"w_pct":88,"h_pct":15,"default_text":"DIGITAL HEROES TRAIL 50K · 2026","font_family":"Space Grotesk","min_font_size":9,"max_font_size":22,"min_tracking":-0.8,"max_tracking":2.5,"shrink_to_fit":true,"color":"#111315","align":"center","rotation":0},
        {"id":"bib_number","label":"Bib Number (CSV: number)","type":"text","x_pct":8,"y_pct":26,"w_pct":84,"h_pct":42,"default_text":"1042","font_family":"Space Grotesk","min_font_size":24,"max_font_size":88,"min_tracking":-2.5,"max_tracking":2,"shrink_to_fit":true,"color":"#111315","align":"center","rotation":0},
        {"id":"athlete_name","label":"Athlete Name (CSV: name)","type":"text","x_pct":8,"y_pct":71,"w_pct":58,"h_pct":18,"default_text":"ELENA ROSTOVA","font_family":"Space Grotesk","min_font_size":9,"max_font_size":24,"min_tracking":-1.5,"max_tracking":1.5,"shrink_to_fit":true,"color":"#2D6A4F","align":"left","rotation":0},
        {"id":"category","label":"Wave / Category (CSV: category)","type":"text","x_pct":68,"y_pct":71,"w_pct":26,"h_pct":18,"default_text":"ELITE W","font_family":"JetBrains Mono","min_font_size":8,"max_font_size":18,"min_tracking":-1,"max_tracking":1.5,"shrink_to_fit":true,"color":"#B97A3D","align":"right","rotation":0}
      ]
    }'::jsonb
  ),
  (
    '33333333-3333-4333-8333-333333333103',
    '22222222-2222-4222-8222-222222222103',
    'Factory Enduro Pro Plate',
    'Gravity MTB',
    '#111315',
    '#B97A3D',
    '{
      "placeholders": [
        {"id":"series","label":"Race Series","type":"text","x_pct":10,"y_pct":10,"w_pct":80,"h_pct":14,"default_text":"HIGHLAND ENDURO SERIES","font_family":"JetBrains Mono","min_font_size":8,"max_font_size":18,"min_tracking":-0.8,"max_tracking":2.5,"shrink_to_fit":true,"color":"#B97A3D","align":"center","rotation":0},
        {"id":"bib_number","label":"Rider Number (CSV: number)","type":"text","x_pct":10,"y_pct":27,"w_pct":80,"h_pct":45,"default_text":"217","font_family":"Space Grotesk","min_font_size":28,"max_font_size":96,"min_tracking":-2.5,"max_tracking":1,"shrink_to_fit":true,"color":"#FAF8F5","align":"center","rotation":0},
        {"id":"athlete_name","label":"Rider Name (CSV: name)","type":"text","x_pct":10,"y_pct":75,"w_pct":80,"h_pct":15,"default_text":"MARCUS VANCE · PRO MEN","font_family":"Space Grotesk","min_font_size":9,"max_font_size":20,"min_tracking":-1.2,"max_tracking":1.5,"shrink_to_fit":true,"color":"#D8E2DC","align":"center","rotation":0}
      ]
    }'::jsonb
  ),
  (
    '33333333-3333-4333-8333-333333333104',
    '22222222-2222-4222-8222-222222222104',
    'Workshop QC Inspection Stamp',
    'Industrial',
    '#FAF8F5',
    '#111315',
    '{
      "placeholders": [
        {"id":"title","label":"Stamp Header","type":"text","x_pct":8,"y_pct":12,"w_pct":84,"h_pct":28,"default_text":"PASSED · QC VERIFIED","font_family":"Space Grotesk","min_font_size":9,"max_font_size":24,"min_tracking":-1,"max_tracking":2,"shrink_to_fit":true,"color":"#111315","align":"center","rotation":0},
        {"id":"meta","label":"Workshop Details","type":"text","x_pct":8,"y_pct":50,"w_pct":84,"h_pct":36,"default_text":"DIGITAL HEROES PRESS · BAY 04","font_family":"JetBrains Mono","min_font_size":7,"max_font_size":15,"min_tracking":-0.8,"max_tracking":1.5,"shrink_to_fit":true,"color":"#2D6A4F","align":"center","rotation":0}
      ]
    }'::jsonb
  ),
  (
    '33333333-3333-4333-8333-333333333105',
    '22222222-2222-4222-8222-222222222105',
    'Podium Monolith Award',
    'Awards',
    '#1C1F22',
    '#C4813E',
    '{
      "placeholders": [
        {"id":"event_title","label":"Championship / Event","type":"text","x_pct":10,"y_pct":14,"w_pct":80,"h_pct":16,"default_text":"NATIONAL GRAVITY FINALS 2026","font_family":"JetBrains Mono","min_font_size":8,"max_font_size":16,"min_tracking":-0.5,"max_tracking":2.5,"shrink_to_fit":true,"color":"#C4813E","align":"center","rotation":0},
        {"id":"category","label":"Placement / Award (CSV: category)","type":"text","x_pct":10,"y_pct":36,"w_pct":80,"h_pct":22,"default_text":"1ST PLACE · ELITE","font_family":"Space Grotesk","min_font_size":12,"max_font_size":30,"min_tracking":-1.2,"max_tracking":2,"shrink_to_fit":true,"color":"#FAF8F5","align":"center","rotation":0},
        {"id":"athlete_name","label":"Recipient (CSV: name)","type":"text","x_pct":10,"y_pct":66,"w_pct":80,"h_pct":18,"default_text":"SOPHIA CHEN","font_family":"Space Grotesk","min_font_size":10,"max_font_size":24,"min_tracking":-1,"max_tracking":1.5,"shrink_to_fit":true,"color":"#D8E2DC","align":"center","rotation":0}
      ]
    }'::jsonb
  ),
  (
    '33333333-3333-4333-8333-333333333106',
    '22222222-2222-4222-8222-222222222106',
    'Architectural Bay Plate',
    'Signage',
    '#1F2428',
    '#FAF8F5',
    '{
      "placeholders": [
        {"id":"code","label":"Zone / Asset Code (CSV: number)","type":"text","x_pct":8,"y_pct":16,"w_pct":84,"h_pct":36,"default_text":"BAY-04 · PRESS","font_family":"JetBrains Mono","min_font_size":12,"max_font_size":42,"min_tracking":-1.5,"max_tracking":2,"shrink_to_fit":true,"color":"#FAF8F5","align":"left","rotation":0},
        {"id":"subtitle","label":"Specification / Label (CSV: name)","type":"text","x_pct":8,"y_pct":60,"w_pct":84,"h_pct":24,"default_text":"AUTHORIZED PRODUCTION PERSONNEL ONLY","font_family":"Space Grotesk","min_font_size":8,"max_font_size":20,"min_tracking":-1,"max_tracking":2,"shrink_to_fit":true,"color":"#B97A3D","align":"left","rotation":0}
      ]
    }'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Live Work Gallery (§01, §12)
INSERT INTO public.gallery_items (id, division_id, product_id, title, client_label, specs_summary, material_name, dimensions_mm, preview_config)
VALUES
  ('44444444-4444-4444-8444-444444444101', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222101', 'Botanical Apothecary Jar Labels', 'Kestrel Goods Co.', '2,500x Die-Cut UV Matte · 3mm bleed', 'Matte Polymeric Vinyl', '85 × 55 mm', '{"bg":"#F5F1EA","fg":"#1C2520","accent":"#2D6A4F","code":"BATCH 09","headline":"KESTREL APOTHECARY"}'::jsonb),
  ('44444444-4444-4444-8444-444444444102', '11111111-1111-4111-8111-111111111102', '22222222-2222-4222-8222-222222222102', 'Pennine Ridge 100K Marathon Bibs', 'Ridgeway Events', '1,200x CSV Variable Merge · Corner Eyelets', 'DuPont Tyvek 105gsm', '210 × 150 mm', '{"bg":"#FFFFFF","fg":"#111315","accent":"#B97A3D","code":"482","headline":"PENNINE 100K"}'::jsonb),
  ('44444444-4444-4444-8444-444444444103', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222103', 'Tweed Valley Enduro Pro Plates', 'Border Gravity', '450x Zip-Slot Plates · Anti-Roost Matte', '1.2mm DH Composite', '195 × 185 mm', '{"bg":"#111315","fg":"#FAF8F5","accent":"#B97A3D","code":"07","headline":"TWEED ENDURO"}'::jsonb),
  ('44444444-4444-4444-8444-444444444104', '11111111-1111-4111-8111-111111111104', '22222222-2222-4222-8222-222222222104', 'Roastery Kraft Bag Inspection Stamp', 'Northmill Coffee', '600dpi Vulcanised Die · Beech Rocker', 'Turned Beechwood Mount', '75 × 40 mm', '{"bg":"#EFE9DF","fg":"#2C2520","accent":"#5A4A42","code":"ROASTED","headline":"NORTHMILL ROASTERS"}'::jsonb),
  ('44444444-4444-4444-8444-444444444105', '11111111-1111-4111-8111-111111111105', '22222222-2222-4222-8222-222222222105', 'National Cyclocross Podium Monoliths', 'Velo Union UK', '24x Variable Winner Etched Awards', 'American Walnut + Acrylic', '130 × 190 mm', '{"bg":"#1E2224","fg":"#FAF8F5","accent":"#C4813E","code":"1ST","headline":"VELO UNION NATIONALS"}'::jsonb),
  ('44444444-4444-4444-8444-444444444106', '11111111-1111-4111-8111-111111111106', '22222222-2222-4222-8222-222222222106', 'Anodised Machine Control Faceplates', 'Airedale CNC', '80x Precision Laser-Cut Plates · 3M Backing', '1.5mm Anodised Alu', '220 × 110 mm', '{"bg":"#20272B","fg":"#FAF8F5","accent":"#2D6A4F","code":"CNC-02","headline":"AIREDALE PRECISION"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
