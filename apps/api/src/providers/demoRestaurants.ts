import type { RestaurantDto } from '@squadchoice/shared';

function createVenueArtworkDataUri(params: {
  title: string;
  accent: string;
  secondary: string;
  badge: string;
}): string {
  const { title, accent, secondary, badge } = params;
  const safeTitle = title.replace(/[<>&"']/g, '');
  const safeBadge = badge.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" role="img" aria-label="${safeTitle}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${accent}" />
      <stop offset="100%" stop-color="${secondary}" />
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#g)" />
  <circle cx="670" cy="110" r="140" fill="#ffffff" fill-opacity="0.12" />
  <circle cx="150" cy="370" r="180" fill="#000000" fill-opacity="0.14" />
  <rect x="44" y="42" width="220" height="36" rx="18" fill="#1c1917" fill-opacity="0.58" />
  <text x="64" y="66" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700">${safeBadge}</text>
  <text x="44" y="348" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="38" font-weight="800">${safeTitle}</text>
  <text x="44" y="388" fill="#faf8f5" fill-opacity="0.9" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="500">Demo Restaurant Visual • Simulated Venue Preview</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEMO_RESTAURANTS: readonly RestaurantDto[] = [
  {
    id: 'demo-olive-courtyard',
    externalId: 'demo-olive-courtyard',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Olive & Ember Courtyard',
    description:
      'Sunlit Mediterranean kitchen known for shareable mezze platters, wood-grilled skewers, and clearly marked vegan and gluten-free bowls.',
    images: [
      createVenueArtworkDataUri({
        title: 'Olive & Ember Courtyard',
        accent: '#d97706',
        secondary: '#15803d',
        badge: 'DEMO • MEDITERRANEAN'
      })
    ],
    locationArea: 'Downtown',
    address: '214 Market St, Downtown',
    distanceKm: 1.2,
    cuisine: 'Mediterranean',
    cuisines: ['Mediterranean', 'Middle Eastern'],
    category: 'Small Plates & Mezze',
    priceTier: '$$',
    estimatedPricePerPerson: 22,
    rating: 4.7,
    reviewCount: 318,
    openingHours: '11:30 – 22:30',
    isOpenAtPreferredTime: true,
    offers: [
      {
        id: 'offer-olive-10',
        title: 'Demo Group Mezze Offer (10% off)',
        description: 'Simulated 10% group table discount on shared mezze platters for 4+ guests.',
        discountPercent: 10,
        discountFlatAmount: null,
        isDemoOffer: true,
        termsNote: 'Demo offer for illustration only; verify directly with venue.'
      }
    ],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: [
        'Halal',
        'Kosher',
        'Gluten-Free',
        'Dairy-Free',
        'Egg-Free',
        'Soy-Free',
        'No Pork',
        'No Beef'
      ],
      allergenWarnings: [],
      keyIngredients: ['Olives', 'Onions']
    },
    ambienceTags: ['Group-Friendly Sharing', 'Cozy Sit-Down', 'Outdoor / Patio'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/olive-and-ember-courtyard',
      websiteUrl: 'https://example.com/venues/olive-and-ember',
      phone: '+1 (555) 014-2280',
      handoffNotice:
        'Reservations are completed externally on the booking partner site. SquadChoice does not confirm table availability.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 22,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: [
        'Based on shared appetizer + main dish per diner.',
        'Estimated 8.5% tax and 10% group service charge.'
      ]
    }
  },
  {
    id: 'demo-saffron-veranda',
    externalId: 'demo-saffron-veranda',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Saffron Veranda Kitchen',
    description:
      'Regional Indian dining room serving slow-simmered lentils, tandoor breads, and customizable spice levels for large squads.',
    images: [
      createVenueArtworkDataUri({
        title: 'Saffron Veranda Kitchen',
        accent: '#e85d35',
        secondary: '#b45309',
        badge: 'DEMO • INDIAN'
      })
    ],
    locationArea: 'Midtown',
    address: '482 Lexington Ave, Midtown',
    distanceKm: 2.1,
    cuisine: 'Indian',
    cuisines: ['Indian'],
    category: 'Curries & Rice',
    priceTier: '$$',
    estimatedPricePerPerson: 21,
    rating: 4.6,
    reviewCount: 412,
    openingHours: '12:00 – 23:00',
    isOpenAtPreferredTime: true,
    offers: [
      {
        id: 'offer-saffron-flat',
        title: 'Demo Family-Style Bundle ($12 off table)',
        description: 'Simulated $12 off total group bill on orders over $80.',
        discountPercent: null,
        discountFlatAmount: 12,
        isDemoOffer: true,
        termsNote: 'Demo offer for cost estimation preview only.'
      }
    ],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Halal', 'Gluten-Free', 'Egg-Free', 'Soy-Free', 'No Pork', 'No Beef'],
      allergenWarnings: ['Dairy'],
      keyIngredients: ['Onions', 'Cilantro', 'Excessive Chili / Heat']
    },
    ambienceTags: ['Group-Friendly Sharing', 'Cozy Sit-Down'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/saffron-veranda',
      websiteUrl: 'https://example.com/venues/saffron-veranda',
      phone: '+1 (555) 014-8891',
      handoffNotice:
        'Completing a reservation opens the external booking partner page. No reservation is confirmed inside SquadChoice.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 21,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: [
        'Assumes shared curries, rice, and naan per guest.',
        'Includes simulated $12 group table discount split across party.'
      ]
    }
  },
  {
    id: 'demo-verde-taco-social',
    externalId: 'demo-verde-taco-social',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Verde Taco & Harvest Social',
    description:
      'Lively patio cantina with 100% corn tortillas, roasted plantain & black bean tacos, and budget-friendly build-your-own bowls.',
    images: [
      createVenueArtworkDataUri({
        title: 'Verde Taco & Harvest',
        accent: '#15803d',
        secondary: '#0f766e',
        badge: 'DEMO • MEXICAN'
      })
    ],
    locationArea: 'Arts District',
    address: '95 Mercer Row, Arts District',
    distanceKm: 1.8,
    cuisine: 'Mexican',
    cuisines: ['Mexican'],
    category: 'Tacos & Wraps',
    priceTier: '$',
    estimatedPricePerPerson: 16,
    rating: 4.5,
    reviewCount: 274,
    openingHours: '11:30 – 22:00',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Halal', 'Gluten-Free', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork'],
      allergenWarnings: [],
      keyIngredients: ['Cilantro', 'Onions', 'Bell Peppers']
    },
    ambienceTags: ['Casual & Quick', 'Group-Friendly Sharing', 'Outdoor / Patio'],
    reservationHandoff: {
      supportsExternalBooking: false,
      bookingProviderName: null,
      bookingUrl: null,
      websiteUrl: 'https://example.com/venues/verde-taco-social',
      phone: '+1 (555) 019-3310',
      handoffNotice:
        'Walk-in & phone-call venue (no external online booking link provided). Contact the restaurant directly to hold a group table.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 16,
      taxRatePercent: 8.5,
      serviceChargePercent: 8,
      assumptions: [
        'Assumes 3 tacos or 1 harvest bowl plus agua fresca per person.',
        'Estimated 8.5% tax and 8% service tip.'
      ]
    }
  },
  {
    id: 'demo-greenleaf-table',
    externalId: 'demo-greenleaf-table',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Greenleaf Harvest Table',
    description:
      'Allergen-conscious seasonal kitchen built on nut-free, gluten-free, and vegan-friendly warm grain bowls plus roasted proteins.',
    images: [
      createVenueArtworkDataUri({
        title: 'Greenleaf Harvest Table',
        accent: '#059669',
        secondary: '#2563eb',
        badge: 'DEMO • ALLERGEN-SAFE'
      })
    ],
    locationArea: 'Downtown',
    address: '108 Elm Plaza, Downtown',
    distanceKm: 0.8,
    cuisine: 'American',
    cuisines: ['American', 'Mediterranean'],
    category: 'Bowls & Salads',
    priceTier: '$$',
    estimatedPricePerPerson: 18,
    rating: 4.8,
    reviewCount: 205,
    openingHours: '11:00 – 21:30',
    isOpenAtPreferredTime: true,
    offers: [
      {
        id: 'offer-greenleaf-5',
        title: 'Demo Weekday Squad Drink Perk (5% off)',
        description: 'Simulated 5% savings on non-alcoholic beverages with bowl orders.',
        discountPercent: 5,
        discountFlatAmount: null,
        isDemoOffer: true,
        termsNote: 'Demo promotion only.'
      }
    ],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: [
        'Halal',
        'Kosher',
        'Gluten-Free',
        'Dairy-Free',
        'Egg-Free',
        'Soy-Free',
        'No Pork',
        'No Beef'
      ],
      allergenWarnings: [],
      keyIngredients: []
    },
    ambienceTags: ['Casual & Quick', 'Quiet Conversation', 'Group-Friendly Sharing'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/greenleaf-harvest',
      websiteUrl: 'https://example.com/venues/greenleaf-harvest',
      phone: '+1 (555) 017-4402',
      handoffNotice:
        'Proceeding opens an external reservation URL. SquadChoice does not process or guarantee table bookings.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 18,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: [
        'Assumes signature warm bowl + sparkling beverage per diner.',
        'Nut-free kitchen protocol noted in demo catalog.'
      ]
    }
  },
  {
    id: 'demo-forno-margherita',
    externalId: 'demo-forno-margherita',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Forno & Fig Trattoria',
    description:
      'Neighborhood wood-fired pizzeria and handmade pasta house with vegan mozzarella options and cozy booth seating.',
    images: [
      createVenueArtworkDataUri({
        title: 'Forno & Fig Trattoria',
        accent: '#cf4a24',
        secondary: '#7c2d12',
        badge: 'DEMO • ITALIAN'
      })
    ],
    locationArea: 'Riverside',
    address: '310 Riverwalk Blvd, Riverside',
    distanceKm: 3.4,
    cuisine: 'Italian',
    cuisines: ['Italian'],
    category: 'Pizza & Flatbreads',
    priceTier: '$$',
    estimatedPricePerPerson: 24,
    rating: 4.6,
    reviewCount: 530,
    openingHours: '12:00 – 23:00',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Halal', 'No Pork', 'No Beef', 'Soy-Free'],
      allergenWarnings: ['Dairy', 'Gluten'],
      keyIngredients: ['Mushrooms', 'Olives', 'Onions']
    },
    ambienceTags: ['Cozy Sit-Down', 'Group-Friendly Sharing', 'Outdoor / Patio'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/forno-and-fig',
      websiteUrl: 'https://example.com/venues/forno-and-fig',
      phone: '+1 (555) 012-9077',
      handoffNotice:
        'External booking link opens outside SquadChoice; confirmation depends on the external provider.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 24,
      taxRatePercent: 8.5,
      serviceChargePercent: 12,
      assumptions: [
        'Assumes shared wood-fired pizzas and salads.',
        'Contains wheat/gluten and dairy in primary menu items.'
      ]
    }
  },
  {
    id: 'demo-kuro-sushi-ramen',
    externalId: 'demo-kuro-sushi-ramen',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Kuro Izakaya & Sushi Bar',
    description:
      'Modern Japanese izakaya featuring sushi platters, vegetable miso ramen, and sleek group dining booths.',
    images: [
      createVenueArtworkDataUri({
        title: 'Kuro Izakaya & Sushi',
        accent: '#1d4ed8',
        secondary: '#0f172a',
        badge: 'DEMO • JAPANESE'
      })
    ],
    locationArea: 'Midtown',
    address: '620 Cedar Ave, Midtown',
    distanceKm: 2.9,
    cuisine: 'Japanese',
    cuisines: ['Japanese'],
    category: 'Sushi & Poke',
    priceTier: '$$$',
    estimatedPricePerPerson: 31,
    rating: 4.8,
    reviewCount: 642,
    openingHours: '17:00 – 23:30',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Dairy-Free', 'No Pork', 'No Beef'],
      allergenWarnings: ['Shellfish', 'Fish', 'Soy'],
      keyIngredients: ['Seafood / Anchovies', 'Mushrooms']
    },
    ambienceTags: ['Quiet Conversation', 'Cozy Sit-Down'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/kuro-izakaya',
      websiteUrl: 'https://example.com/venues/kuro-izakaya',
      phone: '+1 (555) 018-5501',
      handoffNotice:
        'External booking link only. Open during dinner service (17:00–23:30).'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 31,
      taxRatePercent: 8.5,
      serviceChargePercent: 12,
      assumptions: [
        'Assumes signature roll or ramen + shared edamame/gyoza.',
        'Kitchen actively handles shellfish, fish, and soy.'
      ]
    }
  },
  {
    id: 'demo-lotus-thai-kitchen',
    externalId: 'demo-lotus-thai-kitchen',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Lotus & Basil Thai House',
    description:
      'Fragrant Thai curries, wok-tossed rice noodles, and naturally dairy-free coconut broth dishes.',
    images: [
      createVenueArtworkDataUri({
        title: 'Lotus & Basil Thai House',
        accent: '#d97706',
        secondary: '#9333ea',
        badge: 'DEMO • THAI'
      })
    ],
    locationArea: 'University Quarter',
    address: '45 College Way, University Quarter',
    distanceKm: 4.2,
    cuisine: 'Thai',
    cuisines: ['Thai'],
    category: 'Curries & Rice',
    priceTier: '$$',
    estimatedPricePerPerson: 22,
    rating: 4.5,
    reviewCount: 389,
    openingHours: '11:30 – 22:00',
    isOpenAtPreferredTime: true,
    offers: [
      {
        id: 'offer-lotus-15',
        title: 'Demo Lunch & Early Dinner Deal (15% off)',
        description: 'Simulated 15% discount before 19:00 for group reservations.',
        discountPercent: 15,
        discountFlatAmount: null,
        isDemoOffer: true,
        termsNote: 'Simulated time-window offer.'
      }
    ],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Dairy-Free', 'Gluten-Free', 'No Pork', 'No Beef'],
      allergenWarnings: ['Peanut', 'Tree Nut'],
      keyIngredients: ['Cilantro', 'Bell Peppers', 'Excessive Chili / Heat']
    },
    ambienceTags: ['Cozy Sit-Down', 'Group-Friendly Sharing'],
    reservationHandoff: {
      supportsExternalBooking: false,
      bookingProviderName: null,
      bookingUrl: null,
      websiteUrl: 'https://example.com/venues/lotus-basil-thai',
      phone: '+1 (555) 011-7723',
      handoffNotice:
        'No online reservation integration configured for this venue. Call or visit website directly.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 22,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: [
        'Assumes curry or noodle entrée plus Thai iced tea.',
        'Uses peanuts/cashews across core kitchen dishes.'
      ]
    }
  },
  {
    id: 'demo-cedar-grill-mezze',
    externalId: 'demo-cedar-grill-mezze',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Cedar & Sumac Grill',
    description:
      '100% Halal Middle Eastern grill specializing in crisp falafel, warm hummus bowls, and charcoal-grilled skewers.',
    images: [
      createVenueArtworkDataUri({
        title: 'Cedar & Sumac Grill',
        accent: '#b45309',
        secondary: '#15803d',
        badge: 'DEMO • MIDDLE EASTERN'
      })
    ],
    locationArea: 'Downtown',
    address: '302 Oak St, Downtown',
    distanceKm: 1.5,
    cuisine: 'Middle Eastern',
    cuisines: ['Middle Eastern', 'Mediterranean'],
    category: 'Grilled & Skewers',
    priceTier: '$$',
    estimatedPricePerPerson: 20,
    rating: 4.7,
    reviewCount: 295,
    openingHours: '11:00 – 22:30',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Halal', 'Kosher', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork'],
      allergenWarnings: [],
      keyIngredients: ['Onions', 'Cilantro']
    },
    ambienceTags: ['Group-Friendly Sharing', 'Casual & Quick', 'Outdoor / Patio'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/cedar-and-sumac',
      websiteUrl: 'https://example.com/venues/cedar-and-sumac',
      phone: '+1 (555) 016-4090',
      handoffNotice:
        'Booking takes place externally. Confirm Halal & allergen notes directly when booking.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 20,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: ['Assumes mixed grill or falafel platter + shared dips.']
    }
  },
  {
    id: 'demo-seoul-stone-bowl',
    externalId: 'demo-seoul-stone-bowl',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Seoul Stone & Banchan',
    description:
      'Sizzling dolsot bibimbap, tofu stews, and communal Korean banchan spreads built for lively group tables.',
    images: [
      createVenueArtworkDataUri({
        title: 'Seoul Stone & Banchan',
        accent: '#dc2626',
        secondary: '#292524',
        badge: 'DEMO • KOREAN'
      })
    ],
    locationArea: 'Arts District',
    address: '170 Foundry Ln, Arts District',
    distanceKm: 2.6,
    cuisine: 'Korean',
    cuisines: ['Korean'],
    category: 'Bowls & Salads',
    priceTier: '$$',
    estimatedPricePerPerson: 23,
    rating: 4.6,
    reviewCount: 341,
    openingHours: '12:00 – 22:30',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Dairy-Free', 'No Pork'],
      allergenWarnings: ['Soy'],
      keyIngredients: ['Excessive Chili / Heat', 'Mushrooms']
    },
    ambienceTags: ['Group-Friendly Sharing', 'Cozy Sit-Down'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/seoul-stone-banchan',
      websiteUrl: 'https://example.com/venues/seoul-stone-banchan',
      phone: '+1 (555) 013-6612',
      handoffNotice: 'External booking handoff only; SquadChoice does not lock tables.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 23,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: ['Assumes individual bibimbap + shared savory pancakes.']
    }
  },
  {
    id: 'demo-lantern-noodle-bar',
    externalId: 'demo-lantern-noodle-bar',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Lantern Hand-Pulled Noodles',
    description:
      'Casual fast-service noodle bar with customizable broths, vegan mushroom-kombu soup, and quick turnaround.',
    images: [
      createVenueArtworkDataUri({
        title: 'Lantern Noodle Bar',
        accent: '#e85d35',
        secondary: '#4338ca',
        badge: 'DEMO • CHINESE'
      })
    ],
    locationArea: 'University Quarter',
    address: '88 Campus Ave, University Quarter',
    distanceKm: 3.9,
    cuisine: 'Chinese',
    cuisines: ['Chinese'],
    category: 'Noodles & Ramen',
    priceTier: '$',
    estimatedPricePerPerson: 15,
    rating: 4.3,
    reviewCount: 198,
    openingHours: '11:00 – 21:30',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Dairy-Free', 'Egg-Free', 'No Pork', 'No Beef'],
      allergenWarnings: ['Soy', 'Gluten'],
      keyIngredients: ['Mushrooms', 'Onions']
    },
    ambienceTags: ['Casual & Quick', 'Fast Delivery Friendly'],
    reservationHandoff: {
      supportsExternalBooking: false,
      bookingProviderName: null,
      bookingUrl: null,
      websiteUrl: 'https://example.com/venues/lantern-noodles',
      phone: '+1 (555) 015-9940',
      handoffNotice: 'Walk-in counter seating; call ahead for groups of 6+.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 15,
      taxRatePercent: 8.5,
      serviceChargePercent: 8,
      assumptions: ['Assumes hand-pulled noodle bowl + tea.']
    }
  },
  {
    id: 'demo-foundry-craft-bistro',
    externalId: 'demo-foundry-craft-bistro',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Foundry Craft Bistro',
    description:
      'Lively American comfort bistro offering grass-fed burgers, house black-bean burgers, and crispy shareable sides.',
    images: [
      createVenueArtworkDataUri({
        title: 'Foundry Craft Bistro',
        accent: '#475569',
        secondary: '#ea580c',
        badge: 'DEMO • AMERICAN'
      })
    ],
    locationArea: 'Riverside',
    address: '512 Waterfront Walk, Riverside',
    distanceKm: 5.4,
    cuisine: 'American',
    cuisines: ['American'],
    category: 'Burgers & Sandwiches',
    priceTier: '$$',
    estimatedPricePerPerson: 22,
    rating: 4.4,
    reviewCount: 410,
    openingHours: '11:30 – 23:00',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: false,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian'],
      supportedRestrictions: ['No Pork'],
      allergenWarnings: ['Gluten', 'Dairy'],
      keyIngredients: ['Onions', 'Mayo / Heavy Cream']
    },
    ambienceTags: ['Casual & Quick', 'Outdoor / Patio'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/foundry-craft-bistro',
      websiteUrl: 'https://example.com/venues/foundry-craft-bistro',
      phone: '+1 (555) 014-7730',
      handoffNotice: 'Booking is completed on an external partner site.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 22,
      taxRatePercent: 8.5,
      serviceChargePercent: 10,
      assumptions: ['Assumes burger/sandwich + fries per person.']
    }
  },
  {
    id: 'demo-atelier-tasting-house',
    externalId: 'demo-atelier-tasting-house',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Atelier Copper Tasting Room',
    description:
      'Celebration-oriented upscale bistro with seasonal tasting plates, quiet acoustic dining room, and curated mocktails.',
    images: [
      createVenueArtworkDataUri({
        title: 'Atelier Copper Room',
        accent: '#7c3aed',
        secondary: '#1e1b4b',
        badge: 'DEMO • CELEBRATION'
      })
    ],
    locationArea: 'Midtown',
    address: '780 Gallery Mile, Midtown',
    distanceKm: 6.8,
    cuisine: 'Mediterranean',
    cuisines: ['Mediterranean', 'Italian'],
    category: 'Small Plates & Mezze',
    priceTier: '$$$$',
    estimatedPricePerPerson: 46,
    rating: 4.9,
    reviewCount: 184,
    openingHours: '17:30 – 23:00',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
      supportedRestrictions: ['Halal', 'Gluten-Free', 'Dairy-Free', 'No Pork', 'No Beef'],
      allergenWarnings: ['Tree Nut'],
      keyIngredients: ['Mushrooms', 'Olives']
    },
    ambienceTags: ['Quiet Conversation', 'Cozy Sit-Down'],
    reservationHandoff: {
      supportsExternalBooking: true,
      bookingProviderName: 'External Booking Partner (Demo Link)',
      bookingUrl: 'https://example.com/reserve/atelier-copper',
      websiteUrl: 'https://example.com/venues/atelier-copper',
      phone: '+1 (555) 019-9901',
      handoffNotice: 'Upscale venue requires external reservation confirmation.'
    },
    costProfile: {
      estimatedFoodCostPerPerson: 46,
      taxRatePercent: 8.5,
      serviceChargePercent: 15,
      assumptions: ['Assumes 3-course shared celebration menu per guest.']
    }
  }
];
