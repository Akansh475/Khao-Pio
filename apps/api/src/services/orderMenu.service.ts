import type {
  MenuCategoryDto,
  MenuItemDto,
  MenuSearchParams,
  RestaurantMenuDto
} from '@squadchoice/shared';
import { DEMO_MENUS_BY_RESTAURANT } from '../providers/demoMenus.js';
import { AppError } from '../utils/apiResponse.js';
import { RestaurantDiscoveryService } from './restaurantDiscovery.service.js';

export interface OrderMenuSyncStore {
  upsertRestaurantMenu(restaurantId: string, categories: MenuCategoryDto[]): Promise<void>;
}

export function filterMenuCategories(
  categories: MenuCategoryDto[],
  params: MenuSearchParams
): MenuCategoryDto[] {
  const query = params.query?.trim().toLowerCase() ?? '';

  return categories
    .filter((cat) => !params.categoryId || cat.id === params.categoryId)
    .map((cat) => {
      const filteredItems = cat.items.filter((item) => {
        if (query) {
          const hay = [
            item.name,
            item.description,
            item.categoryName,
            ...item.dietaryLabels
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(query)) return false;
        }
        if (params.vegetarianOnly && !item.isVegetarian) return false;
        if (params.veganOnly && !item.isVegan) return false;
        if (
          params.maxPrice !== undefined &&
          Number.isFinite(params.maxPrice) &&
          item.price > params.maxPrice
        ) {
          return false;
        }
        if (params.availableOnly && !item.isAvailable) return false;
        return true;
      });

      return {
        ...cat,
        items: filteredItems
      };
    })
    .filter((cat) => cat.items.length > 0);
}

export class OrderMenuService {
  constructor(
    private readonly getStore: (() => OrderMenuSyncStore) | null,
    private readonly discoveryService: RestaurantDiscoveryService
  ) {}

  private async trySyncMenuToStore(
    restaurantId: string,
    categories: MenuCategoryDto[]
  ): Promise<void> {
    if (!this.getStore || categories.length === 0) return;
    try {
      const store = this.getStore();
      await store.upsertRestaurantMenu(restaurantId, categories);
    } catch {
      // Allow menu browsing even when DB is unconfigured in public read-only preview
    }
  }

  public async getRestaurantMenu(
    restaurantId: string,
    params: MenuSearchParams = {}
  ): Promise<RestaurantMenuDto> {
    const { restaurant, provider } = await this.discoveryService.getRestaurantById(restaurantId);

    const rawCategories = DEMO_MENUS_BY_RESTAURANT[restaurant.id] ?? [];
    if (rawCategories.length === 0 && !restaurant.isDemoData) {
      return {
        restaurant,
        categories: [],
        provider: {
          ...provider,
          message:
            'No live menu feed is configured for this external restaurant provider.'
        },
        isDemoData: false,
        totalItems: 0
      };
    }

    const clonedCategories: MenuCategoryDto[] = rawCategories.map((cat) => ({
      ...cat,
      items: cat.items.map((item) => ({
        ...item,
        dietaryLabels: [...item.dietaryLabels],
        allergens: [...item.allergens],
        customizations: item.customizations.map((c) => ({ ...c }))
      }))
    }));

    await this.trySyncMenuToStore(restaurant.id, clonedCategories);

    const filteredCategories = filterMenuCategories(clonedCategories, params);
    const totalItems = filteredCategories.reduce((sum, cat) => sum + cat.items.length, 0);

    return {
      restaurant,
      categories: filteredCategories,
      provider,
      isDemoData: restaurant.isDemoData,
      totalItems
    };
  }

  public async getMenuItem(
    restaurantId: string,
    menuItemId: string
  ): Promise<{ item: MenuItemDto; menu: RestaurantMenuDto }> {
    const menu = await this.getRestaurantMenu(restaurantId);
    for (const cat of menu.categories) {
      const found = cat.items.find((i) => i.id === menuItemId);
      if (found) {
        return { item: found, menu };
      }
    }
    throw new AppError('Menu item not found.', 404, 'MENU_ITEM_NOT_FOUND');
  }
}
