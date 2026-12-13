import type { MenuCategoryDto, MenuItemCustomizationDto, MenuItemDto } from '@squadchoice/shared';

function dishArt(title: string, bg: string, badge: string): string {
  const safeTitle = title.replace(/[<>&"']/g, '');
  const safeBadge = badge.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" role="img" aria-label="${safeTitle}">
  <rect width="640" height="360" fill="${bg}" />
  <circle cx="540" cy="80" r="100" fill="#ffffff" fill-opacity="0.14" />
  <rect x="28" y="28" width="190" height="30" rx="15" fill="#1c1917" fill-opacity="0.6" />
  <text x="44" y="48" fill="#ffffff" font-family="system-ui, sans-serif" font-size="13" font-weight="700">${safeBadge}</text>
  <text x="28" y="300" fill="#ffffff" font-family="system-ui, sans-serif" font-size="28" font-weight="800">${safeTitle}</text>
  <text x="28" y="330" fill="#ffffff" fill-opacity="0.86" font-family="system-ui, sans-serif" font-size="14">Demo Menu Item Preview</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface RawItemSpec {
  id: string;
  name: string;
  description: string;
  price: number;
  isVegetarian: boolean;
  isVegan: boolean;
  dietaryLabels: string[];
  allergens: string[];
  isAvailable?: boolean;
  accent?: string;
  customizations?: Array<{
    id: string;
    groupName: string;
    optionName: string;
    priceDelta: number;
    isRequired?: boolean;
    maxSelections?: number;
  }>;
}

interface RawCategorySpec {
  id: string;
  name: string;
  description: string;
  items: RawItemSpec[];
}

function buildCategories(restaurantId: string, specs: RawCategorySpec[]): MenuCategoryDto[] {
  return specs.map((cat, catIdx) => {
    const items: MenuItemDto[] = cat.items.map((item, itemIdx) => {
      const customizations: MenuItemCustomizationDto[] = (item.customizations ?? []).map((c) => ({
        id: c.id,
        menuItemId: item.id,
        groupName: c.groupName,
        optionName: c.optionName,
        priceDelta: c.priceDelta,
        isRequired: c.isRequired ?? false,
        maxSelections: c.maxSelections ?? 1,
        isAvailable: true
      }));

      return {
        id: item.id,
        restaurantId,
        categoryId: cat.id,
        categoryName: cat.name,
        name: item.name,
        description: item.description,
        price: item.price,
        imageUrl: dishArt(
          item.name,
          item.accent ?? '#cf4a24',
          item.isVegan ? 'DEMO • VEGAN' : item.isVegetarian ? 'DEMO • VEG' : 'DEMO • HOUSE'
        ),
        isVegetarian: item.isVegetarian,
        isVegan: item.isVegan,
        dietaryLabels: item.dietaryLabels,
        allergens: item.allergens,
        isAvailable: item.isAvailable ?? true,
        isDemoData: true,
        sortOrder: itemIdx,
        customizations
      };
    });

    return {
      id: cat.id,
      restaurantId,
      name: cat.name,
      description: cat.description,
      sortOrder: catIdx,
      items
    };
  });
}

const spiceOptions = (prefix: string) => [
  { id: `${prefix}-mild`, groupName: 'Spice Level', optionName: 'Mild', priceDelta: 0 },
  { id: `${prefix}-med`, groupName: 'Spice Level', optionName: 'Medium', priceDelta: 0 },
  { id: `${prefix}-hot`, groupName: 'Spice Level', optionName: 'Chef Hot', priceDelta: 0 }
];

export const DEMO_MENUS_BY_RESTAURANT: Record<string, MenuCategoryDto[]> = {
  'demo-olive-courtyard': buildCategories('demo-olive-courtyard', [
    {
      id: 'cat-olive-bowls',
      name: 'Signature Bowls & Platters',
      description: 'Nut-free, allergen-conscious Mediterranean mains.',
      items: [
        {
          id: 'item-olive-mezze-bowl',
          name: 'Charred Herb Falafel & Quinoa Bowl',
          description: 'Crisp chickpea falafel, roasted zucchini, hummus, tahini-lemon drizzle, warm rice.',
          price: 15.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Halal', 'Gluten-Free', 'Dairy-Free'],
          allergens: [],
          accent: '#15803d',
          customizations: [
            { id: 'cust-olive-avocado', groupName: 'Add-Ons', optionName: 'Sliced Avocado', priceDelta: 2.5, maxSelections: 2 },
            { id: 'cust-olive-harissa', groupName: 'Sauce', optionName: 'Smoky Harissa Side', priceDelta: 0.75, maxSelections: 2 }
          ]
        },
        {
          id: 'item-olive-chicken-skewer',
          name: 'Lemon Oregano Chicken Souvlaki Plate',
          description: 'Halal-certified grilled chicken skewers, herb rice pilaf, cucumber-tomato salad.',
          price: 18.0,
          isVegetarian: false,
          isVegan: false,
          dietaryLabels: ['Halal', 'High-Protein', 'Dairy-Free', 'Gluten-Free'],
          allergens: [],
          accent: '#d97706',
          customizations: [
            { id: 'cust-olive-extra-skewer', groupName: 'Protein Boost', optionName: 'Extra Chicken Skewer', priceDelta: 4.5 },
            { id: 'cust-olive-garlic', groupName: 'Sauce', optionName: 'Toum Garlic Whip (Vegan)', priceDelta: 0.5 }
          ]
        },
        {
          id: 'item-olive-lamb-special',
          name: 'Slow-Braised Lamb Shank (Dinner Only)',
          description: 'Weekend evening braised lamb over saffron rice.',
          price: 25.0,
          isVegetarian: false,
          isVegan: false,
          dietaryLabels: ['Halal', 'Gluten-Free'],
          allergens: [],
          isAvailable: false,
          accent: '#7c2d12'
        }
      ]
    },
    {
      id: 'cat-olive-sides',
      name: 'Shareable Mezze & Sides',
      description: 'Light starters and group table dips.',
      items: [
        {
          id: 'item-olive-hummus',
          name: 'Roasted Beet & Classic Hummus Duo',
          description: 'Served with gluten-free seeded crackers or warm flatbread.',
          price: 9.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Halal', 'Dairy-Free', 'Gluten-Free'],
          allergens: [],
          accent: '#0f766e',
          customizations: [
            { id: 'cust-olive-gf-crackers', groupName: 'Dipper', optionName: 'Gluten-Free Seeded Crackers', priceDelta: 1.0 }
          ]
        },
        {
          id: 'item-olive-mint-lemonade',
          name: 'Fresh Mint & Citrus Cooler',
          description: 'Pressed lemon, garden mint, sparkling spring water.',
          price: 4.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Gluten-Free', 'Dairy-Free'],
          allergens: [],
          accent: '#059669'
        }
      ]
    }
  ]),

  'demo-saffron-veranda': buildCategories('demo-saffron-veranda', [
    {
      id: 'cat-saffron-curries',
      name: 'Regional Curries & Lentils',
      description: 'Customizable spice levels with rice included.',
      items: [
        {
          id: 'item-saffron-chana',
          name: 'Amritsari Chana Masala & Jeera Rice',
          description: 'Slow-simmered chickpeas with ginger, tomatoes, and cumin basmati rice.',
          price: 15.0,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Halal', 'Gluten-Free', 'Dairy-Free'],
          allergens: [],
          accent: '#d97706',
          customizations: [
            ...spiceOptions('chana'),
            { id: 'cust-saffron-brown-rice', groupName: 'Rice Option', optionName: 'Substitute Brown Basmati', priceDelta: 1.5 }
          ]
        },
        {
          id: 'item-saffron-butter-chicken',
          name: 'Tandoori Chicken Makhani Bowl',
          description: 'Char-grilled halal chicken in velvety tomato-fenugreek gravy with basmati rice.',
          price: 18.5,
          isVegetarian: false,
          isVegan: false,
          dietaryLabels: ['Halal', 'Gluten-Free', 'High-Protein'],
          allergens: ['Dairy'],
          accent: '#e85d35',
          customizations: spiceOptions('makhani')
        },
        {
          id: 'item-saffron-palak-paneer',
          name: 'Saag Paneer & Garlic Naan Combo',
          description: 'Whipped spinach puree with fresh paneer cubes and tandoor-baked flatbread.',
          price: 17.0,
          isVegetarian: true,
          isVegan: false,
          dietaryLabels: ['Vegetarian', 'Halal'],
          allergens: ['Dairy', 'Gluten'],
          accent: '#15803d',
          customizations: spiceOptions('palak')
        }
      ]
    },
    {
      id: 'cat-saffron-breads',
      name: 'Tandoor Breads & Beverages',
      description: 'Sides and mango refreshers.',
      items: [
        {
          id: 'item-saffron-samosa',
          name: 'Crisp Potato & Pea Samosas (2 pcs)',
          description: 'Served with tamarind and mint-cilantro chutneys.',
          price: 7.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Dairy-Free'],
          allergens: ['Gluten'],
          accent: '#b45309'
        },
        {
          id: 'item-saffron-mango-lassi',
          name: 'Alphonso Mango Lassi',
          description: 'Chilled yogurt mango blend with a hint of cardamom.',
          price: 5.5,
          isVegetarian: true,
          isVegan: false,
          dietaryLabels: ['Vegetarian', 'Gluten-Free'],
          allergens: ['Dairy'],
          accent: '#f59e0b'
        }
      ]
    }
  ]),

  'demo-verde-taco-social': buildCategories('demo-verde-taco-social', [
    {
      id: 'cat-verde-tacos',
      name: '100% Corn Street Tacos & Bowls',
      description: 'Naturally gluten-free, peanut-free, and quick-prep.',
      items: [
        {
          id: 'item-verde-blackbean-tacos',
          name: 'Smoky Black Bean & Plantain Tacos (3 pcs)',
          description: 'Heirloom corn tortillas, roasted sweet plantains, pickled onion, avocado crema.',
          price: 13.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Halal'],
          allergens: [],
          accent: '#15803d',
          customizations: [
            { id: 'cust-verde-guac', groupName: 'Add-Ons', optionName: 'Extra House Guacamole', priceDelta: 2.0 },
            { id: 'cust-verde-no-cilantro', groupName: 'Preference', optionName: 'Omit Cilantro', priceDelta: 0 }
          ]
        },
        {
          id: 'item-verde-carne-bowl',
          name: 'Citrus Carne Asada Harvest Bowl',
          description: 'Grilled halal steak, cilantro-lime rice, charred corn, black beans, salsa verde.',
          price: 16.5,
          isVegetarian: false,
          isVegan: false,
          dietaryLabels: ['Halal', 'Gluten-Free', 'Dairy-Free', 'High-Protein'],
          allergens: [],
          accent: '#cf4a24',
          customizations: [
            { id: 'cust-verde-extra-steak', groupName: 'Protein Boost', optionName: 'Double Carne Asada', priceDelta: 4.0 }
          ]
        },
        {
          id: 'item-verde-chips-guac',
          name: 'Warm Corn Chips & Avocado Salsa',
          description: 'Freshly fried corn tortilla chips with tomatillo-avocado salsa.',
          price: 7.0,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free'],
          allergens: [],
          accent: '#0f766e'
        }
      ]
    }
  ]),

  'demo-greenleaf-table': buildCategories('demo-greenleaf-table', [
    {
      id: 'cat-greenleaf-bowls',
      name: 'Allergen-Safe Warm Grain Bowls',
      description: 'Prepared in a nut-free, gluten-free kitchen.',
      items: [
        {
          id: 'item-greenleaf-harvest',
          name: 'Maple Roasted Squash & Chickpea Bowl',
          description: 'Warm wild rice, crispy chickpeas, baby kale, lemon herb vinaigrette.',
          price: 14.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Soy-Free', 'Halal'],
          allergens: [],
          accent: '#059669',
          customizations: [
            { id: 'cust-gl-tofu', groupName: 'Protein Add-On', optionName: 'Herb Baked Tofu', priceDelta: 3.0 },
            { id: 'cust-gl-chicken', groupName: 'Protein Add-On', optionName: 'Grilled Halal Chicken', priceDelta: 4.0 }
          ]
        },
        {
          id: 'item-greenleaf-salmon-plate',
          name: 'Herb-Crusted Wild Salmon Plate',
          description: 'Roasted asparagus, sweet potato mash, citrus olive oil.',
          price: 19.5,
          isVegetarian: false,
          isVegan: false,
          dietaryLabels: ['Pescatarian', 'Gluten-Free', 'Dairy-Free', 'High-Protein'],
          allergens: ['Fish'],
          accent: '#2563eb'
        },
        {
          id: 'item-greenleaf-matcha-chia',
          name: 'Coconut Chia & Berry Cup',
          description: 'Organic coconut milk chia pudding with seasonal berries.',
          price: 6.5,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Gluten-Free', 'Dairy-Free'],
          allergens: [],
          accent: '#15803d'
        }
      ]
    }
  ])
};

const GENERIC_MENU_FALLBACKS: Array<{
  restaurantId: string;
  cuisine: string;
  accent: string;
  basePrice: number;
  allergens: string[];
}> = [
  { restaurantId: 'demo-forno-margherita', cuisine: 'Italian', accent: '#cf4a24', basePrice: 17, allergens: ['Gluten', 'Dairy'] },
  { restaurantId: 'demo-kuro-sushi-ramen', cuisine: 'Japanese', accent: '#1d4ed8', basePrice: 19, allergens: ['Soy', 'Shellfish', 'Fish'] },
  { restaurantId: 'demo-lotus-thai-kitchen', cuisine: 'Thai', accent: '#d97706', basePrice: 16, allergens: ['Peanut'] },
  { restaurantId: 'demo-cedar-grill-mezze', cuisine: 'Middle Eastern', accent: '#b45309', basePrice: 16, allergens: [] },
  { restaurantId: 'demo-seoul-stone-bowl', cuisine: 'Korean', accent: '#dc2626', basePrice: 17, allergens: ['Soy'] },
  { restaurantId: 'demo-lantern-noodle-bar', cuisine: 'Chinese', accent: '#e85d35', basePrice: 13, allergens: ['Soy', 'Gluten'] },
  { restaurantId: 'demo-foundry-craft-bistro', cuisine: 'American', accent: '#475569', basePrice: 16, allergens: ['Gluten', 'Dairy'] },
  { restaurantId: 'demo-atelier-tasting-house', cuisine: 'Mediterranean', accent: '#7c3aed', basePrice: 28, allergens: ['Tree Nut'] }
];

for (const cfg of GENERIC_MENU_FALLBACKS) {
  const slug = cfg.restaurantId.replace('demo-', '');
  DEMO_MENUS_BY_RESTAURANT[cfg.restaurantId] = buildCategories(cfg.restaurantId, [
    {
      id: `cat-${slug}-mains`,
      name: `${cfg.cuisine} Signature Mains`,
      description: `Curated ${cfg.cuisine} dishes prepared for group ordering.`,
      items: [
        {
          id: `item-${slug}-vegan-signature`,
          name: `Plant-Forward ${cfg.cuisine} Harvest Plate`,
          description: `Chef-crafted vegan ${cfg.cuisine} specialty with seasonal vegetables and house aromatics.`,
          price: cfg.basePrice - 2,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Vegetarian', 'Dairy-Free'],
          allergens: cfg.allergens.filter((a) => !['Fish', 'Shellfish', 'Dairy'].includes(a)),
          accent: '#15803d',
          customizations: [
            { id: `cust-${slug}-extra-veg`, groupName: 'Add-Ons', optionName: 'Extra Roasted Greens', priceDelta: 2.0 }
          ]
        },
        {
          id: `item-${slug}-classic-house`,
          name: `House Classic ${cfg.cuisine} Entrée`,
          description: `Most-ordered ${cfg.cuisine} main balanced for individual dining portions.`,
          price: cfg.basePrice,
          isVegetarian: false,
          isVegan: false,
          dietaryLabels: ['High-Protein'],
          allergens: cfg.allergens,
          accent: cfg.accent,
          customizations: [
            { id: `cust-${slug}-upgrade`, groupName: 'Portion', optionName: 'Large Group Portion', priceDelta: 3.5 }
          ]
        },
        {
          id: `item-${slug}-side-starter`,
          name: `Warm ${cfg.cuisine} Side & Dip`,
          description: 'Shareable starter portion.',
          price: 7.5,
          isVegetarian: true,
          isVegan: cfg.allergens.includes('Dairy') ? false : true,
          dietaryLabels: ['Vegetarian'],
          allergens: cfg.allergens.filter((a) => !['Fish', 'Shellfish'].includes(a)),
          accent: cfg.accent
        }
      ]
    }
  ]);
}
