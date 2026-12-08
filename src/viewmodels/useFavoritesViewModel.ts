
import { useAppStateRepository } from '../repositories/AppStateRepository';

export function useFavoritesViewModel() {
  const {meals,hydrated,catalogStatus,catalogError,loadCatalog}=useAppStateRepository();
  const { state, setState } = useAppStateRepository();
  return {
    favoriteIds: state.favorites,
    catalogStatus:hydrated?catalogStatus:'loading' as const,catalogError,retryCatalog:()=>{void loadCatalog().catch(()=>{})},
    favoriteMeals: meals.filter((meal) => state.favorites.includes(meal.id)),
    isFavorite: (mealId: string) => state.favorites.includes(mealId),
    toggleFavorite(mealId: string) {
      setState((current) => ({
        ...current,
        favorites: current.favorites.includes(mealId)
          ? current.favorites.filter((id) => id !== mealId)
          : [...current.favorites, mealId],
      }));
    },
  };
}
